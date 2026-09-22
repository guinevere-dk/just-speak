# P4-03 pilot content review — first-pass authoring record

Original app-authored practice content. This is neither an exhaustive official OPIc bank nor an official task taxonomy.

Authoring and editorial review: Codex during P4-MVP-03, 2026-09-22. No independent human or official review is claimed. No web sources or proprietary question banks were used.

Review criteria: same referent, same time frame, same answer structure, no newly required event or activity across a pair; natural English; Korean meaning preserves the English task. Detail cues may vary within the same scaffold.

The table and exact-prompt appendix below record the **first-pass authoring state**, when 24 Families were active. The independent second-pass audit at the end of this file supersedes that state for the travel experience Family. The mixed historical park Family remains retired.

## Coverage

| Topic | Active Families | Active Variants |
| --- | ---: | ---: |
| travel | 2 | 4 |
| music | 1 | 2 |
| home | 3 | 6 |
| park | 2 | 4 |
| neighborhood | 2 | 4 |
| movies | 2 | 4 |
| cafes | 2 | 4 |
| shopping | 2 | 4 |
| transportation | 2 | 4 |
| exercise | 2 | 4 |
| technology | 2 | 4 |
| weather | 1 | 2 |
| free_time | 1 | 2 |
| **Total** | **24** | **48** |

## Family compatibility audit

| Family | Internal task type | Reusable answer boundary | Variants | Verdict |
| --- | --- | --- | --- | --- |
| `fam_travel_desc` | description | Describe one memorable visited travel destination and its distinctive features. | `var_travel_desc_1`, `var_travel_desc_2` | PASS |
| `fam_travel_exp` | experience | Narrate one problem or difficult challenge during travel, its events and outcome. | `var_travel_exp_1`, `var_travel_exp_2` | PASS |
| `fam_music_routine` | description | Describe habitual music listening and preferred genres or artists. | `var_music_1`, `var_music_2` | PASS |
| `fam_home_change` | comparison | Compare the childhood home with the current home using their key differences. | `var_home_comp_1`, `var_home_comp_2` | PASS |
| `fam_home_current_description` | description | Describe the current home through its layout, rooms and atmosphere; no childhood comparison or past problem. | `var_home_current_description_1`, `var_home_current_description_2` | PASS |
| `fam_home_relaxing_routine` | routine | Explain the usual activities and sequence used to relax at home; no particular room or past occasion required. | `var_home_relaxing_routine_1`, `var_home_relaxing_routine_2` | PASS |
| `fam_park_frequent` | description | Describe the park the learner frequently visits and their usual activities there; it need not be local. | `var_park_frequent_1`, `var_park_frequent_2` | PASS |
| `fam_park_neighborhood` | description | Describe the scenery of an outdoor park in the learner's neighborhood; frequent visits are not assumed. | `var_park_neighborhood_1`, `var_park_neighborhood_2` | PASS |
| `fam_neighborhood_current_area` | description | Describe the current neighborhood through its streets, nearby places and atmosphere; no past comparison. | `var_neighborhood_current_area_1`, `var_neighborhood_current_area_2` | PASS |
| `fam_neighborhood_noticed_change` | change_over_time | Explain one change noticed in the neighborhood, contrasting that same feature before and after and its everyday effect. | `var_neighborhood_noticed_change_1`, `var_neighborhood_noticed_change_2` | PASS |
| `fam_movies_memorable_viewing` | experience | Recount one memorable occasion of watching a movie, including the situation and personal reaction; no required theater visit. | `var_movies_memorable_viewing_1`, `var_movies_memorable_viewing_2` | PASS |
| `fam_movies_viewing_place_preference` | preference_reason | Choose watching movies at home or at a theater and explain reasons for that preference; no particular past event required. | `var_movies_viewing_place_preference_1`, `var_movies_viewing_place_preference_2` | PASS |
| `fam_cafes_familiar_place` | description | Describe one cafe the learner has visited, focusing on the space and atmosphere; no regular visits assumed. | `var_cafes_familiar_place_1`, `var_cafes_familiar_place_2` | PASS |
| `fam_cafes_memorable_visit` | experience | Recount one memorable cafe visit, what happened and why the occasion stands out; no companion or problem required. | `var_cafes_memorable_visit_1`, `var_cafes_memorable_visit_2` | PASS |
| `fam_shopping_everyday_routine` | routine | Explain the usual process for buying everyday necessities, from deciding what is needed to choosing and buying items; online or in person. | `var_shopping_everyday_routine_1`, `var_shopping_everyday_routine_2` | PASS |
| `fam_shopping_purchase_problem` | problem_solution | Recount one problem with a purchased item, what the learner did about it and the outcome; a successful refund is not required. | `var_shopping_purchase_problem_1`, `var_shopping_purchase_problem_2` | PASS |
| `fam_transportation_regular_journey` | routine | Explain the usual journey to one regularly visited destination, including travel method and route; no work commute or vehicle ownership assumed. | `var_transportation_regular_journey_1`, `var_transportation_regular_journey_2` | PASS |
| `fam_transportation_unexpected_delay` | problem_solution | Recount one unexpected delay during a journey, how the learner responded and the result; any travel method is allowed. | `var_transportation_unexpected_delay_1`, `var_transportation_unexpected_delay_2` | PASS |
| `fam_exercise_regular_activity` | routine | Describe a physical activity done regularly, including when, where and the usual session; walking or stretching qualifies. | `var_exercise_regular_activity_1`, `var_exercise_regular_activity_2` | PASS |
| `fam_exercise_first_try` | experience | Recount the first attempt at one physical activity, what happened and how it felt; no continuing routine or achievement required. | `var_exercise_first_try_1`, `var_exercise_first_try_2` | PASS |
| `fam_technology_useful_app` | description | Describe one useful app, how the learner uses it and its everyday benefit; no change-over-time or technical expertise required. | `var_technology_useful_app_1`, `var_technology_useful_app_2` | PASS |
| `fam_technology_device_problem` | problem_solution | Recount one device or app malfunction, the response and outcome; no successful repair or technical knowledge required. | `var_technology_device_problem_1`, `var_technology_device_problem_2` | PASS |
| `fam_weather_preferred_season` | preference_reason | Choose one preferred season and explain the appeal of its weather and activities; no specific past event required. | `var_weather_preferred_season_1`, `var_weather_preferred_season_2` | PASS |
| `fam_free_time_day_off_routine` | routine | Describe the usual flow of a day free of scheduled commitments, from morning through evening; not an ideal or exceptional holiday. | `var_free_time_day_off_routine_1`, `var_free_time_day_off_routine_2` | PASS |

## Exact prompts and Korean meanings

### 기억에 남는 여행 장소 묘사 — fam_travel_desc

Reusable intent: Describe one memorable visited travel destination and its distinctive features.

- **var_travel_desc_1**
  - EN: Tell me about a memorable place you visited on a trip. What does it look like and why is it special?
  - KO: 여행에서 가본 곳 중 기억에 남는 장소를 묘사해 주세요. 어떤 모습이고 왜 특별한가요?
  - Answer task: Memorable visited place: appearance and personal significance.
  - Origin: original_development_fixture; review: pilot_reviewed; eligible: 1

- **var_travel_desc_2**
  - EN: Describe a travel destination that left a deep impression on you. What stands out in your memory?
  - KO: 깊은 인상을 남긴 여행지를 묘사해 주세요. 기억에 가장 남는 것은 무엇인가요?
  - Answer task: Impressive travel destination: description and memorable features.
  - Origin: original_development_fixture; review: pilot_reviewed; eligible: 1

### 여행 중 겪은 뜻밖의 문제와 해결 — fam_travel_exp

Reusable intent: Narrate one problem or difficult challenge during travel, its events and outcome.

- **var_travel_exp_1**
  - EN: Talk about an unexpected problem you experienced while traveling. How did you resolve the situation?
  - KO: 여행 중 겪었던 뜻밖의 문제에 대해 이야기해 주세요. 그 상황을 어떻게 해결했나요?
  - Answer task: Unexpected travel problem and how it was resolved.
  - Origin: original_development_fixture; review: pilot_reviewed; eligible: 1

- **var_travel_exp_2**
  - EN: Have you ever faced a difficult challenge during a trip? Tell me what happened from start to finish.
  - KO: 여행 중에 어려운 일을 겪은 적이 있나요? 처음부터 끝까지 어떤 일이 있었는지 말씀해 주세요.
  - Answer task: Difficult travel challenge: events from beginning to outcome.
  - Origin: original_development_fixture; review: pilot_reviewed; eligible: 1

### 음악 감상 습관과 좋아하는 장르 — fam_music_routine

Reusable intent: Describe habitual music listening and preferred genres or artists.

- **var_music_1**
  - EN: What kind of music do you like listening to? When and where do you usually listen to music?
  - KO: 어떤 종류의 음악을 즐겨 듣나요? 주로 언제 어디서 음악을 듣나요?
  - Answer task: Preferred music and usual listening time/place.
  - Origin: original_development_fixture; review: pilot_reviewed; eligible: 1

- **var_music_2**
  - EN: Tell me about your music listening routine. Do you have any favorite artists or specific genres?
  - KO: 음악 감상 일과에 대해 이야기해 주세요. 특별히 좋아하는 아티스트나 장르가 있나요?
  - Answer task: Listening routine with preferred artists or genres.
  - Origin: original_development_fixture; review: pilot_reviewed; eligible: 1

### 현재 집과 어릴 적 살던 집의 비교 — fam_home_change

Reusable intent: Compare the childhood home with the current home using their key differences.

- **var_home_comp_1**
  - EN: Compare the home you lived in as a child to the home you live in now. What are the key differences?
  - KO: 어릴 적 살던 집과 현재 살고 있는 집을 비교해 주세요. 가장 큰 차이점은 무엇인가요?
  - Answer task: Compare childhood and current homes through key differences.
  - Origin: original_development_fixture; review: pilot_reviewed; eligible: 1

- **var_home_comp_2**
  - EN: What noticeable changes exist between your childhood house and your current living space?
  - KO: 어릴 적 살던 가옥과 현재의 주거 공간 사이에 어떤 눈에 띄는 변화가 있나요?
  - Answer task: Describe differences between childhood and current homes.
  - Origin: original_development_fixture; review: pilot_reviewed; eligible: 1

### 지금 사는 집의 모습 — fam_home_current_description

Reusable intent: Describe the current home through its layout, rooms and atmosphere; no childhood comparison or past problem.

- **var_home_current_description_1**
  - EN: Describe the home you live in now. How is it laid out, and what are its main rooms or spaces like?
  - KO: 지금 사는 집을 묘사해 주세요. 공간은 어떻게 배치되어 있고, 주요 방이나 공간은 어떤 모습인가요?
  - Answer task: Current home: layout and main spaces.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

- **var_home_current_description_2**
  - EN: Help me picture your current home. Tell me about the different spaces and the overall feel of the place.
  - KO: 현재 집의 모습을 떠올릴 수 있게 설명해 주세요. 여러 공간과 집의 전반적인 느낌을 이야기해 주세요.
  - Answer task: The same current home described through its spaces and atmosphere.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

### 집에서 쉬는 평소 방식 — fam_home_relaxing_routine

Reusable intent: Explain the usual activities and sequence used to relax at home; no particular room or past occasion required.

- **var_home_relaxing_routine_1**
  - EN: What do you usually do when you have time to relax at home? Describe your usual activities and how you spend that time.
  - KO: 집에서 쉴 시간이 생기면 보통 무엇을 하나요? 평소 하는 활동과 시간을 보내는 방식을 설명해 주세요.
  - Answer task: Usual relaxation activities at home and how that time is spent.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

- **var_home_relaxing_routine_2**
  - EN: Tell me about your routine for unwinding at home. Walk me through the things you normally do to relax.
  - KO: 집에서 긴장을 풀고 쉬는 평소 방식을 이야기해 주세요. 보통 무엇을 하며 쉬는지 차례대로 설명해 주세요.
  - Answer task: The same home relaxation routine and its usual sequence.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

### 자주 방문하는 공원과 평소 활동 — fam_park_frequent

Reusable intent: Describe the park the learner frequently visits and their usual activities there; it need not be local.

- **var_park_frequent_1**
  - EN: Describe a park you frequently visit. What activities do you typically do when you go there?
  - KO: 자주 방문하는 공원을 묘사해 주세요. 그곳에 가면 주로 어떤 활동을 하나요?
  - Answer task: Frequently visited park and usual activities, not necessarily in the neighborhood.
  - Origin: original_development_fixture; review: pilot_reviewed; eligible: 1

- **var_park_frequent_2**
  - EN: Tell me about a park you go to often. What is the park like, and how do you usually spend your time there?
  - KO: 자주 가는 공원에 대해 이야기해 주세요. 어떤 모습의 공원이고, 그곳에서 보통 무엇을 하며 시간을 보내나요?
  - Answer task: The same frequently visited park, its features and usual activities; no neighborhood requirement.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

### 동네 야외 공원의 풍경 — fam_park_neighborhood

Reusable intent: Describe the scenery of an outdoor park in the learner's neighborhood; frequent visits are not assumed.

- **var_park_neighborhood_1**
  - EN: Tell me about the outdoor park in your neighborhood. What does the scenery look like?
  - KO: 동네에 있는 야외 공원에 대해 말씀해 주세요. 주변 풍경은 어떤 모습인가요?
  - Answer task: Neighborhood outdoor park and scenery, not necessarily a frequently visited park.
  - Origin: original_development_fixture; review: pilot_reviewed; eligible: 1

- **var_park_neighborhood_2**
  - EN: Describe an outdoor park in your neighborhood. What would someone see in and around that park?
  - KO: 동네에 있는 야외 공원을 묘사해 주세요. 그 공원 안과 주변에서 어떤 풍경을 볼 수 있나요?
  - Answer task: The same neighborhood outdoor park and its scenery; no regular visits or activities assumed.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

### 지금 사는 동네의 모습 — fam_neighborhood_current_area

Reusable intent: Describe the current neighborhood through its streets, nearby places and atmosphere; no past comparison.

- **var_neighborhood_current_area_1**
  - EN: Describe the neighborhood where you live. What places are nearby, and what is the area like?
  - KO: 지금 사는 동네를 묘사해 주세요. 주변에는 어떤 곳들이 있고, 동네 분위기는 어떤가요?
  - Answer task: Current neighborhood: nearby places and atmosphere.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

- **var_neighborhood_current_area_2**
  - EN: Help me picture your neighborhood. Tell me about the streets, nearby places, and the general atmosphere.
  - KO: 동네의 모습을 떠올릴 수 있게 설명해 주세요. 거리와 주변 장소, 전반적인 분위기는 어떤가요?
  - Answer task: Picture the current neighborhood using its streets, places and atmosphere.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

### 동네에서 눈에 띈 변화 — fam_neighborhood_noticed_change

Reusable intent: Explain one change noticed in the neighborhood, contrasting that same feature before and after and its everyday effect.

- **var_neighborhood_noticed_change_1**
  - EN: Tell me about one change you have noticed in your neighborhood. What was it like before, and how has the change affected daily life?
  - KO: 동네에서 눈에 띈 변화 한 가지를 이야기해 주세요. 예전에는 어땠고, 그 변화가 일상에 어떤 영향을 주었나요?
  - Answer task: One neighborhood change: before, after and everyday effect.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

- **var_neighborhood_noticed_change_2**
  - EN: Think of something in your neighborhood that is different now. Describe how it used to be and what the change means for everyday life.
  - KO: 동네에서 지금은 달라진 것 한 가지를 떠올려 보세요. 예전 모습과 그 변화가 일상에 미친 영향을 설명해 주세요.
  - Answer task: The same changed neighborhood feature, its earlier state and daily impact.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

### 기억에 남는 영화 감상 경험 — fam_movies_memorable_viewing

Reusable intent: Recount one memorable occasion of watching a movie, including the situation and personal reaction; no required theater visit.

- **var_movies_memorable_viewing_1**
  - EN: Tell me about a memorable time you watched a movie. What did you watch, and what made that experience stay with you?
  - KO: 영화를 봤던 경험 중 기억에 남는 한 번을 이야기해 주세요. 어떤 영화를 봤고, 왜 그 경험이 기억에 남았나요?
  - Answer task: One movie-viewing occasion, the movie and why the experience was memorable.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

- **var_movies_memorable_viewing_2**
  - EN: Think of a movie-watching experience you still remember clearly. Describe the occasion and explain why it was memorable for you.
  - KO: 지금도 생생하게 기억나는 영화 감상 경험을 떠올려 보세요. 당시 상황과 그 경험이 기억에 남는 이유를 설명해 주세요.
  - Answer task: The same movie-viewing occasion and its personal significance.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

### 영화 보기 좋아하는 장소와 이유 — fam_movies_viewing_place_preference

Reusable intent: Choose watching movies at home or at a theater and explain reasons for that preference; no particular past event required.

- **var_movies_viewing_place_preference_1**
  - EN: Would you rather watch a movie at home or at a theater? Explain your preference and what you enjoy about that setting.
  - KO: 집과 영화관 중 어디에서 영화를 보는 것을 더 좋아하나요? 선호하는 이유와 그 장소에서 즐기는 점을 설명해 주세요.
  - Answer task: Home versus theater preference and reasons.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

- **var_movies_viewing_place_preference_2**
  - EN: When you can choose between watching a movie at home and going to a theater, which do you prefer? Tell me why it suits you.
  - KO: 집에서 보기와 영화관 가기 중 선택할 수 있다면 어느 쪽을 더 좋아하나요? 그 방식이 자신에게 잘 맞는 이유를 말씀해 주세요.
  - Answer task: The same home-or-theater choice, supported by personal reasons.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

### 가본 카페의 공간과 분위기 — fam_cafes_familiar_place

Reusable intent: Describe one cafe the learner has visited, focusing on the space and atmosphere; no regular visits assumed.

- **var_cafes_familiar_place_1**
  - EN: Describe a cafe you have been to. What does the space look like, and what kind of atmosphere does it have?
  - KO: 가본 카페 한 곳을 묘사해 주세요. 공간은 어떻게 생겼고 어떤 분위기인가요?
  - Answer task: One visited cafe: physical space and atmosphere.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

- **var_cafes_familiar_place_2**
  - EN: Picture a cafe you know from a visit. Tell me about its layout, surroundings, and overall feel.
  - KO: 방문해서 알고 있는 카페 한 곳을 떠올려 보세요. 공간 배치와 주변 모습, 전반적인 느낌을 이야기해 주세요.
  - Answer task: The same visited cafe described through layout and atmosphere.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

### 기억에 남는 카페 방문 — fam_cafes_memorable_visit

Reusable intent: Recount one memorable cafe visit, what happened and why the occasion stands out; no companion or problem required.

- **var_cafes_memorable_visit_1**
  - EN: Tell me about a cafe visit you remember well. What happened during that visit, and why does it stand out?
  - KO: 기억에 남는 카페 방문을 이야기해 주세요. 그때 어떤 일이 있었고, 왜 특별히 기억에 남나요?
  - Answer task: One cafe visit: events and reason it is memorable.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

- **var_cafes_memorable_visit_2**
  - EN: Think of a memorable occasion at a cafe. Describe how you spent your time there and what made that visit special.
  - KO: 카페에서 보낸 기억에 남는 한때를 떠올려 보세요. 그곳에서 무엇을 하며 시간을 보냈고, 왜 특별한 방문이었나요?
  - Answer task: The same cafe occasion, activities and personal significance.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

### 생활용품을 사는 평소 과정 — fam_shopping_everyday_routine

Reusable intent: Explain the usual process for buying everyday necessities, from deciding what is needed to choosing and buying items; online or in person.

- **var_shopping_everyday_routine_1**
  - EN: How do you usually shop for everyday necessities? Walk me through how you decide what to buy and how you make your purchases.
  - KO: 생활에 필요한 물건은 보통 어떻게 사나요? 무엇을 살지 정하는 것부터 구매까지 평소 과정을 설명해 주세요.
  - Answer task: Usual necessities-shopping process, from planning to purchase.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

- **var_shopping_everyday_routine_2**
  - EN: Describe your normal routine for buying things you need regularly. How do you prepare, choose the items, and buy them?
  - KO: 정기적으로 필요한 물건을 사는 평소 방식을 설명해 주세요. 어떻게 준비하고, 물건을 고르고, 구매하나요?
  - Answer task: The same routine for planning, choosing and buying necessities.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

### 구매한 물건의 문제와 대응 — fam_shopping_purchase_problem

Reusable intent: Recount one problem with a purchased item, what the learner did about it and the outcome; a successful refund is not required.

- **var_shopping_purchase_problem_1**
  - EN: Tell me about a problem with something you bought. What was wrong, what did you do about it, and how did it turn out?
  - KO: 구매한 물건에 문제가 있었던 경험을 이야기해 주세요. 무엇이 문제였고, 어떻게 대응했으며, 결과는 어땠나요?
  - Answer task: One purchased-item problem, response and outcome.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

- **var_shopping_purchase_problem_2**
  - EN: Describe a time when an item you purchased had a problem. Explain the issue, the steps you took, and what happened in the end.
  - KO: 구매한 물건에 문제가 있었던 때를 설명해 주세요. 문제의 내용과 대응 과정, 최종 결과를 말씀해 주세요.
  - Answer task: The same purchase problem from discovery through response to outcome.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

### 자주 가는 곳까지 이동하는 방법 — fam_transportation_regular_journey

Reusable intent: Explain the usual journey to one regularly visited destination, including travel method and route; no work commute or vehicle ownership assumed.

- **var_transportation_regular_journey_1**
  - EN: Choose a place you go to regularly. How do you usually get there? Describe your route and the way you travel.
  - KO: 정기적으로 가는 곳 한 곳을 골라 주세요. 보통 어떻게 가나요? 이동 경로와 방법을 설명해 주세요.
  - Answer task: One regular journey: destination, route and travel method.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

- **var_transportation_regular_journey_2**
  - EN: Think of a trip you make often in your daily life. Take me through the usual journey from where you start to your destination.
  - KO: 일상에서 자주 이동하는 구간을 떠올려 보세요. 출발지에서 목적지까지 평소에 어떻게 가는지 차례대로 설명해 주세요.
  - Answer task: The same everyday journey from starting point to destination.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

### 이동 중 지연과 대응 — fam_transportation_unexpected_delay

Reusable intent: Recount one unexpected delay during a journey, how the learner responded and the result; any travel method is allowed.

- **var_transportation_unexpected_delay_1**
  - EN: Tell me about a time you were unexpectedly delayed while getting somewhere. What caused the delay, and what did you do?
  - KO: 어딘가로 가던 중 예상치 못하게 지체된 경험을 이야기해 주세요. 원인은 무엇이었고, 어떻게 대응했나요?
  - Answer task: One journey delay, its cause and the response.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

- **var_transportation_unexpected_delay_2**
  - EN: Describe a journey that took longer than you expected because of a delay. Explain what happened, how you handled it, and the outcome.
  - KO: 지연 때문에 예상보다 오래 걸린 이동 경험을 설명해 주세요. 어떤 일이 있었고, 어떻게 대응했으며, 결과는 어땠나요?
  - Answer task: The same delayed journey, response and outcome.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

### 평소 몸을 움직이는 활동 — fam_exercise_regular_activity

Reusable intent: Describe a physical activity done regularly, including when, where and the usual session; walking or stretching qualifies.

- **var_exercise_regular_activity_1**
  - EN: Tell me about a physical activity you do regularly, such as walking or stretching. When and where do you do it, and what is a typical session like?
  - KO: 걷기나 스트레칭처럼 평소에 몸을 움직이는 활동을 이야기해 주세요. 언제 어디서 하고, 보통 어떻게 진행하나요?
  - Answer task: One regular physical activity: setting, timing and typical session.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

- **var_exercise_regular_activity_2**
  - EN: Describe your routine for one activity that keeps you moving. Explain when you do it, where you do it, and what you usually do during it.
  - KO: 몸을 움직이기 위해 하는 활동 하나의 평소 방식을 설명해 주세요. 언제 어디서 하며, 활동 중에는 보통 무엇을 하나요?
  - Answer task: The same physical activity and its usual time, place and steps.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

### 새로운 운동을 처음 해 본 경험 — fam_exercise_first_try

Reusable intent: Recount the first attempt at one physical activity, what happened and how it felt; no continuing routine or achievement required.

- **var_exercise_first_try_1**
  - EN: Think of the first time you tried a new physical activity. What did you try, what happened, and how did you feel about it?
  - KO: 새로운 운동이나 신체 활동을 처음 해 본 때를 떠올려 보세요. 무엇을 시도했고, 어떤 일이 있었으며, 기분은 어땠나요?
  - Answer task: One first attempt at a physical activity, events and feelings.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

- **var_exercise_first_try_2**
  - EN: Tell me about your first experience with an exercise or physical activity. Describe that occasion and your reaction to trying it.
  - KO: 운동이나 신체 활동을 처음 해 본 경험을 이야기해 주세요. 당시 상황과 직접 해 보면서 느낀 점을 설명해 주세요.
  - Answer task: The same first activity experience and personal reaction.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

### 일상에 도움이 되는 앱 — fam_technology_useful_app

Reusable intent: Describe one useful app, how the learner uses it and its everyday benefit; no change-over-time or technical expertise required.

- **var_technology_useful_app_1**
  - EN: Tell me about an app that is useful in your daily life. What does it do, how do you use it, and why is it helpful?
  - KO: 일상생활에 도움이 되는 앱 하나를 이야기해 주세요. 어떤 기능이 있고, 어떻게 사용하며, 왜 도움이 되나요?
  - Answer task: One useful app: function, personal use and everyday benefit.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

- **var_technology_useful_app_2**
  - EN: Describe an app you use to make everyday life easier. Explain its main features and how they help you with something you do.
  - KO: 일상을 편하게 해 주는 앱 하나를 묘사해 주세요. 주요 기능과 그 기능이 자신의 활동에 어떻게 도움이 되는지 설명해 주세요.
  - Answer task: The same app, its useful features and the learner's use of them.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

### 기기나 앱의 문제에 대응한 경험 — fam_technology_device_problem

Reusable intent: Recount one device or app malfunction, the response and outcome; no successful repair or technical knowledge required.

- **var_technology_device_problem_1**
  - EN: Tell me about a time a device or app did not work as expected. What was the problem, and what did you do about it?
  - KO: 기기나 앱이 예상대로 작동하지 않았던 경험을 이야기해 주세요. 무엇이 문제였고, 어떻게 대응했나요?
  - Answer task: One device or app malfunction and the learner's response.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

- **var_technology_device_problem_2**
  - EN: Describe a problem you had while using a device or app. Explain what went wrong, how you handled it, and what happened afterward.
  - KO: 기기나 앱을 사용하다 겪은 문제를 설명해 주세요. 무엇이 잘못되었고, 어떻게 대응했으며, 그 후에는 어떻게 되었나요?
  - Answer task: The same malfunction, response and outcome.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

### 좋아하는 계절과 그 이유 — fam_weather_preferred_season

Reusable intent: Choose one preferred season and explain the appeal of its weather and activities; no specific past event required.

- **var_weather_preferred_season_1**
  - EN: Which season do you enjoy most? Tell me about its weather and the things you like doing that make it your favorite.
  - KO: 어느 계절을 가장 좋아하나요? 그 계절의 날씨와 즐겨 하는 활동을 바탕으로 좋아하는 이유를 말씀해 주세요.
  - Answer task: Preferred season, its weather and enjoyable activities.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

- **var_weather_preferred_season_2**
  - EN: Describe your favorite season and explain why you look forward to it. How do the weather and your activities make it enjoyable?
  - KO: 가장 좋아하는 계절과 그 계절을 기다리는 이유를 설명해 주세요. 날씨와 활동이 어떤 즐거움을 주나요?
  - Answer task: The same preferred season supported by weather and activity reasons.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

### 일정이 없는 날의 평소 일과 — fam_free_time_day_off_routine

Reusable intent: Describe the usual flow of a day free of scheduled commitments, from morning through evening; not an ideal or exceptional holiday.

- **var_free_time_day_off_routine_1**
  - EN: When you have a day with no scheduled commitments, how do you usually spend it? Take me through a typical day from morning to evening.
  - KO: 정해진 일정이 없는 날에는 보통 어떻게 시간을 보내나요? 아침부터 저녁까지 평소 일과를 설명해 주세요.
  - Answer task: Usual uncommitted day, in morning-to-evening order.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

- **var_free_time_day_off_routine_2**
  - EN: Describe your usual routine on a day when your time is your own. What do you normally do as the day goes along?
  - KO: 시간을 자유롭게 쓸 수 있는 날의 평소 일과를 설명해 주세요. 하루 동안 보통 무엇을 하며 지내나요?
  - Answer task: The same ordinary free day and its sequence of activities.
  - Origin: original_app_authored; review: pilot_reviewed; eligible: 1

## Second-pass independent semantic audit — P4-MVP-03B

Date: 2026-09-22. This is a new, adversarial source review, separate from the first-pass authoring verdict above. All 13 pack files were read again. For every active Variant, its Family ID, topic, `task_type`, `answer_intent`, `answer_task`, English prompt and Korean meaning were compared directly from source. The first-pass table was not used as evidence. This remains a Codex editorial audit, not human or official OPIc certification.

**Final result:** 25 active Families, 48 active Variants, 13 Topics; **PASS 25, QUESTIONABLE 0, FAIL 0**. There are two retired Families (`fam_park_routine`, `fam_travel_exp`) and four retired Variants. The original 38 P4-03 authored prompts are unchanged; second-pass prompt edits: **0**. Second-pass Family splits: **1**; merges: **0**. The travel split reissues two original development-fixture wordings under new IDs and Families, so neither reissue is falsely marked as newly authored.

### Complete active Family and Variant audit ledger

Each row checks the listed active Variant ID(s) against the actual English and Korean source text, the Family intent and task type. “Shared answer” names content that can satisfy every Variant in that row without changing the main story or structure. A one-Variant Family passes its narrow intent independently. All 48 active Variants appear once below. EN/KO `PASS` means both wordings request the same core task and no translation adds or drops a material requirement.

| Active Family / topic / task type | Active Variant IDs | Shared answer / adversarial boundary | EN/KO | Result |
| --- | --- | --- | --- | --- |
| `fam_travel_desc` / travel / description | `var_travel_desc_1`, `var_travel_desc_2` | One memorable visited destination, its appearance and memorable features; a generic trip chronology would fail both. | PASS | PASS |
| `fam_travel_unexpected_problem` / travel / problem_solution | `var_travel_unexpected_problem_1` | One unexpected travel problem and its resolution. | PASS | PASS |
| `fam_travel_difficult_challenge` / travel / experience | `var_travel_difficult_challenge_1` | One difficult trip event from start through outcome; no solution is assumed. | PASS | PASS |
| `fam_music_routine` / music / description | `var_music_1`, `var_music_2` | Usual listening time/place and favored genre; an artist is optional in the second wording. | PASS | PASS |
| `fam_home_change` / home / comparison | `var_home_comp_1`, `var_home_comp_2` | Childhood home versus current living space and key differences. | PASS | PASS |
| `fam_home_current_description` / home / description | `var_home_current_description_1`, `var_home_current_description_2` | Current rooms/layout/atmosphere; childhood comparison is a different task. | PASS | PASS |
| `fam_home_relaxing_routine` / home / routine | `var_home_relaxing_routine_1`, `var_home_relaxing_routine_2` | Usual sequence of relaxation activities at home, not a one-off event. | PASS | PASS |
| `fam_park_frequent` / park / description | `var_park_frequent_1`, `var_park_frequent_2` | One often-visited park, what it is like and usual activities; no neighborhood constraint. | PASS | PASS |
| `fam_park_neighborhood` / park / description | `var_park_neighborhood_1`, `var_park_neighborhood_2` | Scenery in/around one local outdoor park; no visit frequency is required. | PASS | PASS |
| `fam_neighborhood_current_area` / neighborhood / description | `var_neighborhood_current_area_1`, `var_neighborhood_current_area_2` | Current streets, nearby places and atmosphere; no past-versus-present answer. | PASS | PASS |
| `fam_neighborhood_noticed_change` / neighborhood / change_over_time | `var_neighborhood_noticed_change_1`, `var_neighborhood_noticed_change_2` | One changed local feature, before/after and daily effect. | PASS | PASS |
| `fam_movies_memorable_viewing` / movies / experience | `var_movies_memorable_viewing_1`, `var_movies_memorable_viewing_2` | One memorable viewing occasion, movie, situation and personal significance; not a film review alone. | PASS | PASS |
| `fam_movies_viewing_place_preference` / movies / preference_reason | `var_movies_viewing_place_preference_1`, `var_movies_viewing_place_preference_2` | Home-or-theater choice with reasons; no viewing event is required. | PASS | PASS |
| `fam_cafes_familiar_place` / cafes / description | `var_cafes_familiar_place_1`, `var_cafes_familiar_place_2` | One visited cafe's layout, immediate surroundings and atmosphere; no memorable visit event. | PASS | PASS |
| `fam_cafes_memorable_visit` / cafes / experience | `var_cafes_memorable_visit_1`, `var_cafes_memorable_visit_2` | One specific cafe occasion, what happened/how time was spent and why memorable. | PASS | PASS |
| `fam_shopping_everyday_routine` / shopping / routine | `var_shopping_everyday_routine_1`, `var_shopping_everyday_routine_2` | Usual necessities purchase sequence: prepare, choose, buy. | PASS | PASS |
| `fam_shopping_purchase_problem` / shopping / problem_solution | `var_shopping_purchase_problem_1`, `var_shopping_purchase_problem_2` | One faulty purchase, response and outcome; a successful refund is not required. | PASS | PASS |
| `fam_transportation_regular_journey` / transportation / routine | `var_transportation_regular_journey_1`, `var_transportation_regular_journey_2` | One repeated route, starting point, destination and travel method. | PASS | PASS |
| `fam_transportation_unexpected_delay` / transportation / problem_solution | `var_transportation_unexpected_delay_1`, `var_transportation_unexpected_delay_2` | One delayed journey, cause, response and outcome; the first wording does not forbid an outcome. | PASS | PASS |
| `fam_exercise_regular_activity` / exercise / routine | `var_exercise_regular_activity_1`, `var_exercise_regular_activity_2` | One habitual activity, when/where and typical session. | PASS | PASS |
| `fam_exercise_first_try` / exercise / experience | `var_exercise_first_try_1`, `var_exercise_first_try_2` | One first attempt at physical activity and personal reaction; no ongoing habit. | PASS | PASS |
| `fam_technology_useful_app` / technology / description | `var_technology_useful_app_1`, `var_technology_useful_app_2` | One app, features, personal use and everyday benefit. | PASS | PASS |
| `fam_technology_device_problem` / technology / problem_solution | `var_technology_device_problem_1`, `var_technology_device_problem_2` | One malfunction, response and what happened next; no successful repair required. | PASS | PASS |
| `fam_weather_preferred_season` / weather / preference_reason | `var_weather_preferred_season_1`, `var_weather_preferred_season_2` | Favorite season justified by weather and activities. | PASS | PASS |
| `fam_free_time_day_off_routine` / free_time / routine | `var_free_time_day_off_routine_1`, `var_free_time_day_off_routine_2` | An ordinary unscheduled day's sequence; not an exceptional holiday. | PASS | PASS |

The 48 English prompts were also checked for grammatical/natural wording, length, duplicate phrasing and ambiguous task changes. The 48 Korean meanings were checked against each English requirement. No material learner-facing wording defect remained. Minor detail cues inside one scaffold were not treated as separate answer intents.

### Genuine correction: travel experience split

The previous `fam_travel_exp` verdict was wrong. `var_travel_exp_1` required an **unexpected problem and resolution**. `var_travel_exp_2` allowed a **difficult challenge from start to finish** with no unexpected problem or resolution. A strenuous hike, for example, could answer the latter but not the former. A shared `AnswerVersion` could therefore be invalid. The old Family and both old Variants are now retired, retaining their IDs, parents, exact EN/KO prompts and `original_development_fixture` source. They remain available to historical notes and prompt snapshots, but never enter new selection.

`fam_travel_unexpected_problem` → `var_travel_unexpected_problem_1` and `fam_travel_difficult_challenge` → `var_travel_difficult_challenge_1` are the active narrow intents. The new Variant IDs explicitly refer to the retired IDs through `replaces_variant_id`; their original prompt wordings and source provenance are unchanged. There is no silent migration of an old note to either new Family. A one-Variant Family is deliberate here: making a second wording merely to keep a pair would create content outside this freeze task.

### Cross-Family collision audit

The 25 active `answer_intent` values were compared pairwise: **325 pairs**. `DUPLICATE_INTENT`: **0**. The 14 same-topic pairs and three cross-topic pairs below are `OVERLAPPING_BUT_DISTINCT`: **17**; the remaining **308** are `CLEARLY_DISTINCT`. Topic overlap alone was never used to merge or split. The three cross-topic overlaps are current neighborhood versus local park scenery, frequent park versus regular exercise, and a free day's routine versus home relaxation. Their primary referent or time span differs. Within travel, destination description, unexpected problem and difficult challenge now have distinct answer structures. Within every other two-intent topic, description/routine/preference is separate from event, problem or change; home has three distinct structures. An answer may incidentally touch two Families, but their full task scopes are not interchangeable.

### Highest-risk five Families

| Family | Why the pair or boundary was risky | Final judgment |
| --- | --- | --- |
| `fam_travel_exp` (retired) | Unexpected problem plus resolution was grouped with any difficult trip challenge. A challenge need not contain a problem or solution. | **FAIL found and corrected** through new Families; no active questionable version remains. |
| `fam_cafes_familiar_place` | Variant 2 says “surroundings,” which could tempt an unrelated neighborhood description. | **PASS**: both require the same visited cafe; layout, immediate surroundings and atmosphere fit one place description. |
| `fam_park_frequent` | Variant 1 stresses usual activities; Variant 2 adds physical description. | **PASS**: both are a description of the same frequently visited park and habitual time there. |
| `fam_music_routine` | One wording asks when/where and the other mentions artists or genres. | **PASS**: a habitual listening answer with a favored genre satisfies both; artist is optional. |
| `fam_travel_desc` | “Place visited on a trip” can be read more broadly than “destination.” | **PASS**: one visited destination chosen as the memorable place, with appearance and standout features, answers both without changing story. |
