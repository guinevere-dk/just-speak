import type {SubmissionSummary} from '../../services/submissionJournal';
/** Local facts only: missing responses never prove that a reservation was released. */
export function submissionStatus(item:Pick<SubmissionSummary,'readyToSave'|'stage'>){
 if(item.readyToSave)return ['녹음 보관됨','대본·피드백 생성 완료','추가 차감 없이 저장'] as const;
 if(item.stage==='prepared')return ['녹음 보관됨','대본·피드백 없음','피드백 미사용'] as const;
 return ['녹음 보관됨','대본·피드백 생성 확인 필요','처리·차감 상태 확인 필요'] as const;
}
