import ExpoModulesCore
import Foundation
import StoreKit

private actor VeroryTransactionStore {
  private var cache: [String: StoreKit.Transaction] = [:]
  private var lastQueryStats: [String: Int] = ["ce": 0, "uf": 0, "unv": 0, "sync": 0]

  func put(_ transaction: StoreKit.Transaction) {
    cache[String(transaction.id)] = transaction
  }

  func take(_ transactionId: String) -> StoreKit.Transaction? {
    return cache.removeValue(forKey: transactionId)
  }

  func setLastQueryStats(ce: Int, uf: Int, unv: Int, sync: Int) {
    lastQueryStats = ["ce": ce, "uf": uf, "unv": unv, "sync": sync]
  }

  func getLastQueryStats() -> [String: Int] {
    return lastQueryStats
  }

  func clear() {
    cache.removeAll()
  }
}

public class VeroryStoreKitModule: Module {
  private let txStore = VeroryTransactionStore()
  private var updatesTask: Task<Void, Never>?
  private var storefrontTask: Task<Void, Never>?

  private static func decimalToMicrosString(_ decimal: Decimal) -> String {
    let scaled = NSDecimalNumber(decimal: decimal).multiplying(byPowerOf10: 6)
    let handler = NSDecimalNumberHandler(
      roundingMode: .plain,
      scale: 0,
      raiseOnExactness: false,
      raiseOnOverflow: false,
      raiseOnUnderflow: false,
      raiseOnDivideByZero: false
    )
    return scaled.rounding(accordingToBehavior: handler).stringValue
  }

  private func startUpdatesListener() {
    if updatesTask == nil {
      updatesTask = Task.detached { [weak self] in
        for await result in StoreKit.Transaction.updates {
          if Task.isCancelled { break }
          guard let self else { break }
          if case .verified(let tx) = result {
            // Never auto-finish here; JS calls finishTransaction only after server 200 verification.
            await self.txStore.put(tx)
            self.emit(event: "StoreKitTransactionsChanged", payload: [
              "transactionId": String(tx.id),
              "productId": tx.productID,
            ])
          }
        }
      }
    }
    if storefrontTask == nil {
      storefrontTask = Task.detached { [weak self] in
        for await _ in Storefront.updates {
          if Task.isCancelled { break }
          guard let self else { break }
          self.emit(event: "StoreKitTransactionsChanged", payload: [
            "transactionId": "",
            "productId": "",
          ])
        }
      }
    }
  }

  private func stopUpdatesListener() {
    updatesTask?.cancel()
    updatesTask = nil
    storefrontTask?.cancel()
    storefrontTask = nil
  }

  public func definition() -> ModuleDefinition {
    Name("VeroryStoreKit")

    Events("StoreKitTransactionsChanged")

    OnStartObserving("StoreKitTransactionsChanged") {
      self.startUpdatesListener()
    }

    OnStopObserving("StoreKitTransactionsChanged") {
      self.stopUpdatesListener()
    }

    OnDestroy {
      self.stopUpdatesListener()
      Task {
        await self.txStore.clear()
      }
    }

    AsyncFunction("getCreditPackOffers") { (productIds: [String], promise: Promise) in
      Task {
        do {
          let products = try await Product.products(for: productIds)
          let offers: [[String: Any]] = products.map { product in
            return [
              "productId": product.id,
              "formattedPrice": product.displayPrice,
              "displayPrice": product.displayPrice,
              "priceAmountMicros": Self.decimalToMicrosString(product.price),
              "currencyCode": product.priceFormatStyle.currencyCode,
              "purchaseOptionId": "buy",
              "offerToken": "storekit2",
            ]
          }
          promise.resolve(offers)
        } catch {
          promise.reject("BILLING_UNAVAILABLE", "BILLING_UNAVAILABLE")
        }
      }
    }

    AsyncFunction("purchaseCreditPack") { (productId: String, appAccountToken: String, promise: Promise) in
      guard let uuid = UUID(uuidString: appAccountToken) else {
        promise.reject("BILLING_UNAVAILABLE", "BILLING_UNAVAILABLE")
        return
      }
      Task { @MainActor in
        do {
          let products = try await Product.products(for: [productId])
          guard let product = products.first else {
            promise.reject("OFFER_UNAVAILABLE", "OFFER_UNAVAILABLE")
            return
          }
          let purchaseResult = try await product.purchase(options: [.appAccountToken(uuid)])
          switch purchaseResult {
          case .success(let verificationResult):
            switch verificationResult {
            case .verified(let tx):
              let txId = String(tx.id)
              await self.txStore.put(tx)
              // Deliberately do NOT call tx.finish() until server confirms verification.
              promise.resolve([[
                "productIds": [tx.productID],
                "purchaseToken": verificationResult.jwsRepresentation,
                "transactionId": txId,
                "state": "purchased",
              ]])
            case .unverified:
              promise.reject("STOREKIT_UNVERIFIED", "STOREKIT_UNVERIFIED")
            }
          case .userCancelled:
            promise.reject("PURCHASE_CANCELED", "PURCHASE_CANCELED")
          case .pending:
            promise.resolve([[
              "productIds": [productId],
              "purchaseToken": "",
              "transactionId": "",
              "state": "pending",
            ]])
          @unknown default:
            promise.reject("BILLING_UNAVAILABLE", "BILLING_UNAVAILABLE")
          }
        } catch {
          promise.reject("BILLING_UNAVAILABLE", "BILLING_UNAVAILABLE")
        }
      }
    }

    AsyncFunction("finishTransaction") { (transactionId: String, promise: Promise) in
      Task {
        if let cached = await self.txStore.take(transactionId) {
          await cached.finish()
          promise.resolve(nil)
          return
        }
        for await result in StoreKit.Transaction.unfinished {
          if case .verified(let tx) = result, String(tx.id) == transactionId {
            await tx.finish()
            promise.resolve(nil)
            return
          }
        }
        for await result in StoreKit.Transaction.currentEntitlements {
          if case .verified(let tx) = result, String(tx.id) == transactionId {
            await tx.finish()
            promise.resolve(nil)
            return
          }
        }
        promise.resolve(nil)
      }
    }

    AsyncFunction("getLastQueryDiagnostics") { (promise: Promise) in
      Task {
        promise.resolve(await self.txStore.getLastQueryStats())
      }
    }

    AsyncFunction("queryCreditPacks") { (sync: Bool, promise: Promise) in
      Task {
        var didSync = 0
        var lastCe = 0
        var lastUf = 0
        var lastUnv = 0
        do {
          var res = await self.collectLocalTransactions()
          lastCe = res.ce
          lastUf = res.uf
          lastUnv = res.unv
          if sync && res.items.isEmpty {
            didSync = 1
            try await AppStore.sync()
            res = await self.collectLocalTransactions()
            lastCe = res.ce
            lastUf = res.uf
            lastUnv = res.unv
          }
          await self.txStore.setLastQueryStats(ce: lastCe, uf: lastUf, unv: lastUnv, sync: didSync)
          promise.resolve(res.items)
        } catch StoreKitError.userCancelled {
          await self.txStore.setLastQueryStats(ce: lastCe, uf: lastUf, unv: lastUnv, sync: didSync)
          promise.reject("PURCHASE_CANCELED", "PURCHASE_CANCELED")
        } catch {
          await self.txStore.setLastQueryStats(ce: lastCe, uf: lastUf, unv: lastUnv, sync: didSync)
          promise.reject("BILLING_UNAVAILABLE", "BILLING_UNAVAILABLE")
        }
      }
    }
  }

  private func collectLocalTransactions() async -> (items: [[String: Any]], ce: Int, uf: Int, unv: Int) {
    var seen = Set<String>()
    var items: [[String: Any]] = []
    var ce = 0
    var uf = 0
    var unv = 0

    for await result in StoreKit.Transaction.unfinished {
      switch result {
      case .verified(let tx):
        uf += 1
        let txId = String(tx.id)
        if seen.insert(txId).inserted {
          await self.txStore.put(tx)
          items.append([
            "productIds": [tx.productID],
            "purchaseToken": result.jwsRepresentation,
            "transactionId": txId,
            "state": "purchased",
          ])
        }
      case .unverified:
        unv += 1
      }
    }

    for await result in StoreKit.Transaction.currentEntitlements {
      switch result {
      case .verified(let tx):
        ce += 1
        let txId = String(tx.id)
        if seen.insert(txId).inserted {
          items.append([
            "productIds": [tx.productID],
            "purchaseToken": result.jwsRepresentation,
            "transactionId": txId,
            "state": "purchased",
          ])
        }
      case .unverified:
        unv += 1
      }
    }

    return (items, ce, uf, unv)
  }
}
