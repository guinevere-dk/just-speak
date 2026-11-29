import type {SubmissionSummary} from '../../services/submissionJournal';
/** Local facts only: missing responses never prove that a reservation was released. */
export function submissionStatus(item:Pick<SubmissionSummary,'readyToSave'|'stage'>){
 if(item.readyToSave)return ['녹음은 안전하게 보관됐어요','대본·코칭 생성 완료','추가 차감 없이 저장할 수 있어요'] as const;
 if(item.stage==='prepared')return ['녹음은 안전하게 보관됐어요','대본·코칭 없음','코칭 횟수는 차감되지 않았어요'] as const;
 return ['녹음은 안전하게 보관됐어요','대본·코칭 생성 확인 필요','처리·차감 상태 확인 필요'] as const;
}
