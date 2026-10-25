import { assertQuestionCatalog, QuestionCatalog } from '../../domain/questionCatalog';
import { travelPack } from './travel';
import { musicPack } from './music';
import { homePack } from './home';
import { parkPack } from './park';
import { neighborhoodPack } from './neighborhood';
import { moviesPack } from './movies';
import { cafesPack } from './cafes';
import { shoppingPack } from './shopping';
import { transportationPack } from './transportation';
import { exercisePack } from './exercise';
import { technologyPack } from './technology';
import { weatherPack } from './weather';
import { freeTimePack } from './freeTime';

import { peoplePack } from './people';
import { workPack } from './work';
import { studyPack } from './study';
import { cookingPack } from './cooking';
import { restaurantsPack } from './restaurants';
import { healthPack } from './health';
import { publicServicesPack } from './publicServices';
import { celebrationsPack } from './celebrations';
import { sportsPack } from './sports';
import { environmentPack } from './environment';
import { clothingPack } from './clothing';
import { mediaPack } from './media';
import { reportedPack } from './reported';

// Pack ordering affects presentation only, never IDs, Family semantics or history.
// Add reviewed content to its pack; never infer answer reuse from a topic label.
export const QUESTION_PACKS: readonly QuestionCatalog[] = [travelPack, musicPack, homePack, parkPack,
  neighborhoodPack, moviesPack, cafesPack, shoppingPack, transportationPack, exercisePack,
  technologyPack, weatherPack, freeTimePack,
  peoplePack, workPack, studyPack, cookingPack, restaurantsPack, healthPack, publicServicesPack, celebrationsPack, sportsPack, environmentPack, clothingPack, mediaPack, reportedPack];

export const QUESTION_CATALOG: QuestionCatalog = {
  families: QUESTION_PACKS.flatMap(pack => pack.families),
  variants: QUESTION_PACKS.flatMap(pack => pack.variants),
};
assertQuestionCatalog(QUESTION_CATALOG);

export const ACTIVE_QUESTION_FAMILIES = QUESTION_CATALOG.families.filter(family => family.selection_status === 'active');
export const ACTIVE_QUESTION_VARIANTS = QUESTION_CATALOG.variants.filter(variant => variant.selection_status === 'active');
