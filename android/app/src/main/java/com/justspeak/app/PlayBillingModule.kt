package com.justspeak.app

import android.os.Handler
import android.os.Looper
import com.android.billingclient.api.*
import com.facebook.react.bridge.*
import java.util.concurrent.atomic.AtomicInteger
import com.facebook.react.modules.core.DeviceEventManagerModule

/** Store inventory and checkout only. Server verification/acknowledgement owns entitlement; never consume or grant here. */
class PlayBillingModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context), PurchasesUpdatedListener {
  private val main = Handler(Looper.getMainLooper())
  private val connections = mutableListOf<Pair<Promise, () -> Unit>>()
  private var connecting = false
  private var destroyed = false
  private var purchasePromise: Promise? = null
  private var purchasingProduct: String? = null
  private var purchaseLaunched = false
  private val sessionGeneration = AtomicInteger(0)
  private var purchaseTimeout: Runnable? = null
  private val client = BillingClient.newBuilder(context).setListener(this)
    .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
    .enableAutoServiceReconnection().build()

  override fun getName() = "PlayBilling"
  @ReactMethod fun addListener(eventName: String) { /* NativeEventEmitter contract. */ }
  @ReactMethod fun removeListeners(count: Double) { /* No entitlement state is retained on the device. */ }

  private fun reject(promise: Promise, code: String = "PLAY_BILLING_UNAVAILABLE") = promise.reject(code, code)
  private fun connected(promise: Promise, action: () -> Unit) {
    main.post {
      if (destroyed) { reject(promise); return@post }
      if (client.isReady) { action(); return@post }
      connections.add(Pair(promise, action))
      if (connecting) return@post
      connecting = true
      val timeout = Runnable { if (connecting) finishConnection(false) }
      main.postDelayed(timeout, 15000)
      client.startConnection(object : BillingClientStateListener {
        override fun onBillingSetupFinished(result: BillingResult) {
          main.post { main.removeCallbacks(timeout); finishConnection(result.responseCode == BillingClient.BillingResponseCode.OK) }
        }
        override fun onBillingServiceDisconnected() { /* Automatic service reconnection handles later API calls. */ }
      })
    }
  }
  private fun finishConnection(ok: Boolean) {
    if (!connecting) return
    connecting = false
    val pending = connections.toList(); connections.clear()
    pending.forEach { (promise, action) -> if (ok && !destroyed) action() else reject(promise) }
  }
  private fun purchasesArray(purchases: List<Purchase>): WritableArray = Arguments.createArray().also { array ->
    purchases.forEach { purchase ->
      array.pushMap(Arguments.createMap().apply {
        putString("purchaseToken", purchase.purchaseToken)
        putString("state", when (purchase.purchaseState) {
          Purchase.PurchaseState.PURCHASED -> "purchased"
          Purchase.PurchaseState.PENDING -> "pending"
          else -> "unknown"
        })
        putArray("productIds", Arguments.createArray().also { products -> purchase.products.forEach { products.pushString(it) } })
      })
    }
  }
  private fun queryDetails(ids: List<String>, promise: Promise, failure: (() -> Unit)? = null, productType: String = BillingClient.ProductType.SUBS, action: (List<ProductDetails>) -> Unit) {
    var completed = false
    val fail = { if (failure != null) failure() else reject(promise) }
    val timeout = Runnable { if (!completed) { completed = true; fail() } }
    main.postDelayed(timeout, 15000)
    val params = QueryProductDetailsParams.newBuilder().setProductList(ids.map { id ->
      QueryProductDetailsParams.Product.newBuilder().setProductId(id).setProductType(productType).build()
    }).build()
    client.queryProductDetailsAsync(params) { result, details ->
      main.post {
        if (!completed) {
          completed = true; main.removeCallbacks(timeout)
          if (result.responseCode == BillingClient.BillingResponseCode.OK && !destroyed) action(details.productDetailsList) else fail()
        }
      }
    }
  }
  @ReactMethod
  fun getCreditPackOffers(productIds: ReadableArray, promise: Promise) {
    val ids = (0 until productIds.size()).map { productIds.getString(it) ?: "" }
    val allowed = setOf(
      "verory_coaching_5", "verory_coaching_15", "verory_coaching_30",
      "verory_cram_boost_pack",
      "verory_mock_half_1", "verory_mock_half_3",
      "verory_mock_full_1", "verory_mock_full_3",
      "verory_beginner_starter", "verory_beginner_focus",
      "verory_exam_half_pack", "verory_exam_master_pack", "verory_exam_all_in_one"
    )
    if (ids.isEmpty() || ids.size > 20 || ids.any { it !in allowed }) { reject(promise); return }
    connected(promise) {
      queryDetails(ids, promise, productType = BillingClient.ProductType.INAPP) { products ->
        val offers = Arguments.createArray()
        products.forEach { product -> product.oneTimePurchaseOfferDetailsList.orEmpty().forEach { offer ->
          if (offer.offerId == null && offer.rentalDetails == null && offer.preorderDetails == null && offer.purchaseOptionId == "buy" && !offer.offerToken.isNullOrEmpty()) {
            offers.pushMap(Arguments.createMap().apply {
              putString("productId", product.productId); putString("purchaseOptionId", offer.purchaseOptionId)
              putString("offerToken", offer.offerToken); putString("formattedPrice", offer.formattedPrice)
              putString("priceAmountMicros", offer.priceAmountMicros.toString()); putString("currencyCode", offer.priceCurrencyCode)
            })
          }
        } }
        promise.resolve(offers)
      }
    }
  }
  @ReactMethod
  fun queryCreditPacks(promise: Promise) {
    connected(promise) {
      var completed = false
      val timeout = Runnable { if (!completed) { completed = true; reject(promise) } }
      main.postDelayed(timeout, 15000)
      client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build()) { result, purchases ->
        main.post { if (!completed) {
          completed = true; main.removeCallbacks(timeout)
          if (result.responseCode == BillingClient.BillingResponseCode.OK && !destroyed) promise.resolve(purchasesArray(purchases)) else reject(promise)
        } }
      }
    }
  }
  @ReactMethod
  fun purchaseCreditPack(productId: String, purchaseOptionId: String, offerToken: String, obfuscatedAccountId: String,
    expectedPriceMicros: String, expectedCurrency: String, promise: Promise) {
    val prices = mapOf(
      "verory_coaching_5" to "2900000000",
      "verory_coaching_15" to "6900000000",
      "verory_coaching_30" to "11900000000",
      "verory_cram_boost_pack" to "3900000000",
      "verory_mock_half_1" to "2900000000",
      "verory_mock_half_3" to "7500000000",
      "verory_mock_full_1" to "4900000000",
      "verory_mock_full_3" to "12900000000",
      "verory_beginner_starter" to "5900000000",
      "verory_beginner_focus" to "10900000000",
      "verory_exam_half_pack" to "7900000000",
      "verory_exam_master_pack" to "9900000000",
      "verory_exam_all_in_one" to "17900000000"
    )
    if (prices[productId] != expectedPriceMicros || purchaseOptionId != "buy" || expectedCurrency != "KRW" || offerToken.isEmpty() || offerToken.length > 4096 || !Regex("^[A-Za-z0-9_-]{16,64}$").matches(obfuscatedAccountId)) { reject(promise, "OFFER_UNAVAILABLE"); return }
    val generation = sessionGeneration.get()
    connected(promise) {
      if (generation != sessionGeneration.get()) { reject(promise, "ACCOUNT_CHANGED"); return@connected }
      if (purchasePromise != null) { reject(promise, "PURCHASE_IN_PROGRESS"); return@connected }
      purchasePromise = promise; purchasingProduct = productId
      purchaseTimeout = Runnable { finishPurchaseError("PURCHASE_RESTORE_REQUIRED") }.also { main.postDelayed(it, 180000) }
      queryDetails(listOf(productId), promise, failure = { finishPurchaseError("PLAY_BILLING_UNAVAILABLE") }, productType = BillingClient.ProductType.INAPP) { products ->
        if (generation != sessionGeneration.get()) { finishPurchaseError("ACCOUNT_CHANGED"); return@queryDetails }
        val product = products.find { it.productId == productId }
        val offer = product?.oneTimePurchaseOfferDetailsList?.find { it.purchaseOptionId == purchaseOptionId && it.offerToken == offerToken }
        val activity = context.currentActivity
        if (product == null || offer == null || activity == null || offer.offerId != null || offer.rentalDetails != null || offer.preorderDetails != null || offer.priceAmountMicros.toString() != expectedPriceMicros || offer.priceCurrencyCode != expectedCurrency) { finishPurchaseError("OFFER_UNAVAILABLE"); return@queryDetails }
        val params = BillingFlowParams.newBuilder().setObfuscatedAccountId(obfuscatedAccountId)
          .setProductDetailsParamsList(listOf(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(product).setOfferToken(offerToken).build())).build()
        purchaseLaunched = true
        val result = client.launchBillingFlow(activity, params)
        if (result.responseCode != BillingClient.BillingResponseCode.OK) finishPurchaseError(if (result.responseCode == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) "PURCHASE_RESTORE_REQUIRED" else "PLAY_BILLING_UNAVAILABLE")
      }
    }
  }
  @ReactMethod
  fun getSubscriptionOffers(productIds: ReadableArray, promise: Promise) {
    val ids = (0 until productIds.size()).map { productIds.getString(it) ?: "" }
    if (ids.isEmpty() || ids.size > 8 || ids.any { !Regex("^[a-z0-9][a-z0-9._-]{0,149}$").matches(it) }) { reject(promise, "BILLING_UNAVAILABLE"); return }
    connected(promise) {
      queryDetails(ids, promise) { details ->
        val offers = Arguments.createArray()
        details.forEach { product -> product.subscriptionOfferDetails.orEmpty().forEach { offer ->
          // Only ordinary auto-renewing base plans are offered. No silently selected trial or discounted offer.
          val phases = offer.pricingPhases.pricingPhaseList
          if (offer.offerId == null && offer.installmentPlanDetails == null && phases.size == 1 && phases[0].recurrenceMode == ProductDetails.RecurrenceMode.INFINITE_RECURRING) {
            val phase = phases[0]
            offers.pushMap(Arguments.createMap().apply {
              putString("productId", product.productId); putString("basePlanId", offer.basePlanId); putString("offerToken", offer.offerToken)
              putString("formattedPrice", phase.formattedPrice); putString("currencyCode", phase.priceCurrencyCode)
              putString("billingPeriod", phase.billingPeriod); putString("priceAmountMicros", phase.priceAmountMicros.toString())
            })
          }
        } }
        promise.resolve(offers)
      }
    }
  }
  @ReactMethod
  fun querySubscriptions(promise: Promise) {
    connected(promise) {
      var completed = false
      val timeout = Runnable { if (!completed) { completed = true; reject(promise) } }
      main.postDelayed(timeout, 15000)
      val params = QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).includeSuspendedSubscriptions(true).build()
      client.queryPurchasesAsync(params) { result, purchases ->
        main.post {
          if (!completed) {
            completed = true; main.removeCallbacks(timeout)
            if (result.responseCode == BillingClient.BillingResponseCode.OK && !destroyed) promise.resolve(purchasesArray(purchases)) else reject(promise)
          }
        }
      }
    }
  }
  @ReactMethod
  fun purchaseSubscription(productId: String, basePlanId: String, offerToken: String, obfuscatedAccountId: String,
    expectedPriceMicros: String, expectedCurrency: String, expectedPeriod: String, promise: Promise) {
    if (!Regex("^[a-z0-9][a-z0-9._-]{0,149}$").matches(productId) || !Regex("^[a-z0-9][a-z0-9._-]{0,149}$").matches(basePlanId)
      || offerToken.isBlank() || !Regex("^[A-Za-z0-9_-]{16,64}$").matches(obfuscatedAccountId)) { reject(promise, "BILLING_UNAVAILABLE"); return }
    val generation = sessionGeneration.get()
    connected(promise) {
      if (generation != sessionGeneration.get()) { reject(promise, "ACCOUNT_CHANGED"); return@connected }
      if (purchasePromise != null) { reject(promise, "PURCHASE_IN_PROGRESS"); return@connected }
      purchasePromise = promise; purchasingProduct = productId; purchaseLaunched = false
      purchaseTimeout = Runnable { finishPurchaseError("PURCHASE_RESTORE_REQUIRED") }.also { main.postDelayed(it, 180000) }
      // Refresh ProductDetails immediately before checkout; stale/ineligible offer tokens fail closed.
      queryDetails(listOf(productId), promise, { if (purchasePromise === promise) finishPurchaseError("PLAY_BILLING_UNAVAILABLE") }) { details ->
        if (purchasePromise !== promise || generation != sessionGeneration.get()) return@queryDetails
        val product = details.singleOrNull { it.productId == productId }
        val offer = product?.subscriptionOfferDetails?.singleOrNull { it.basePlanId == basePlanId && it.offerId == null && it.offerToken == offerToken }
        val phases = offer?.pricingPhases?.pricingPhaseList.orEmpty()
        val phase = phases.singleOrNull()
        val activity = context.currentActivity
        if (product == null || offer == null || activity == null) { finishPurchaseError("OFFER_UNAVAILABLE"); return@queryDetails }
        if (offer.installmentPlanDetails != null || phase == null || phase.recurrenceMode != ProductDetails.RecurrenceMode.INFINITE_RECURRING
          || phase.priceAmountMicros.toString() != expectedPriceMicros || phase.priceCurrencyCode != expectedCurrency || phase.billingPeriod != expectedPeriod) {
          finishPurchaseError("OFFER_UNAVAILABLE"); return@queryDetails
        }
        val params = BillingFlowParams.newBuilder().setObfuscatedAccountId(obfuscatedAccountId)
          .setProductDetailsParamsList(listOf(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(product).setOfferToken(offer.offerToken).build())).build()
        if (generation != sessionGeneration.get()) { finishPurchaseError("ACCOUNT_CHANGED"); return@queryDetails }
        purchaseLaunched = true
        val result = client.launchBillingFlow(activity, params)
        if (result.responseCode != BillingClient.BillingResponseCode.OK) finishPurchaseError(if (result.responseCode == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) "PURCHASE_RESTORE_REQUIRED" else "PLAY_BILLING_UNAVAILABLE")
      }
    }
  }
  private fun clearPurchase() {
    purchaseTimeout?.let { main.removeCallbacks(it) }; purchaseTimeout = null; purchasePromise = null; purchasingProduct = null; purchaseLaunched = false
  }
  @ReactMethod
  fun cancelPendingPurchase() {
    sessionGeneration.incrementAndGet()
    main.post { if (!purchaseLaunched) finishPurchaseError("ACCOUNT_CHANGED") }
  }
  private fun finishPurchaseError(code: String) { val promise = purchasePromise; clearPurchase(); promise?.let { reject(it, code) } }
  override fun onPurchasesUpdated(result: BillingResult, purchases: List<Purchase>?) {
    main.post {
      if (destroyed) return@post
      if (result.responseCode == BillingClient.BillingResponseCode.OK && purchases != null) {
        // Listener also covers pending-completion/out-of-app purchases. Client will requery and verify server-side.
        context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("PlayBillingPurchasesChanged", null)
        val promise = purchasePromise
        val selected = purchases.filter { it.products.contains(purchasingProduct) }
        if (promise != null && selected.isNotEmpty()) { clearPurchase(); promise.resolve(purchasesArray(selected)) }
      } else if (purchasePromise != null) finishPurchaseError(if (result.responseCode == BillingClient.BillingResponseCode.USER_CANCELED) "PURCHASE_CANCELED" else "PLAY_BILLING_UNAVAILABLE")
    }
  }
  override fun invalidate() {
    main.post {
      destroyed = true; finishConnection(false); finishPurchaseError("PLAY_BILLING_UNAVAILABLE"); client.endConnection()
    }
    super.invalidate()
  }
}
