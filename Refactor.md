# Refactor Log

`grx` 프론트엔드의 구조 변경 이력을 버전별로 관리한다.

## Versioning

- 형식: `vMAJOR.MINOR.PATCH`
- MAJOR: 디렉터리 구조, 라우팅, 데이터 흐름처럼 광범위한 변경
- MINOR: 페이지 또는 기능 단위 컴포넌트 재구성
- PATCH: import 정리, 타입 보완, 작은 중복 제거
- 최신 버전을 문서 상단에 추가한다.
- 각 버전에는 변경 범위, 파일 구조, 동작 영향, 검증 결과, 미검증 항목을 기록한다.

---

## v3.5.0 - 2027-01-01

### 목표

- 사이트에 들어오면 꾸한성 유튜브 플레이리스트를 무작위로 계속 재생하는 CD 모양 BGM 플레이어를 넣는다.

### 변경 사항

- `Layout.tsx`에 한 번 마운트해 페이지를 옮겨도 음악이 이어진다. `/castle`은 Layout 밖이라 플레이어가 없다.
- `bgmQueue.ts`: 셔플 큐(순수 함수). 한 바퀴를 다 돌면 다시 섞고, 바퀴가 바뀔 때 같은 곡이 이어지지 않는다. 재생할 수 없는 곡은 건너뛰고 전부 실패하면 멈춘다.
- `youtubePlayer.ts`: YouTube IFrame Player API 로드와 재생 제어. 소리 있는 자동재생이 막히면 첫 클릭·키 입력에서 시작하고, 사용자가 직접 멈추면 다시 켜지 않는다.
- `bgmSound.ts`: 볼륨(기본 20)·음소거를 localStorage `bgm.sound`에 저장.
- `bgmPosition.ts`: CD를 끌어 옮긴 위치를 localStorage `bgm.position`에 저장. 화면 밖·헤더 밑으로는 CSS가 막고, 펼칠 때 자리가 모자라면 패널이 화면 안으로 들어온다.
- 첫 방문 안내 말풍선: CD를 눌러 보거나 옮긴 적이 없으면 옆에 12초 동안 보인다(`bgm.opened`).
- `BgmPlayer.tsx`: 오른쪽 아래 CD(재생 중에만 회전), 펼치면 영상·곡 제목·이전/재생/다음·볼륨. 접어도 iframe은 유지하고 `visibility`로만 숨긴다.

### 변경 파일

- `src/components/bgm/`(신규): `BgmPlayer.tsx`, `youtubePlayer.ts`, `bgmQueue.ts`, `bgmSound.ts`, `bgmPosition.ts`
- `src/components/Layout.tsx`, `src/styles/global.css`

### Verification

- `npm run build`: PASS.
- 큐 로직 임시 스크립트(곡 수 1~7, 무작위 실패 4,000회): PASS.
- 헤드리스 Chrome: 자동재생 차단 뒤 첫 클릭 시작, 첫 클릭이 재생 버튼일 때, 일시정지 유지, 이전/다음, 재생 불가 곡 건너뛰기·전부 실패 시 정지, 페이지 이동 중 재생 유지, `/castle` 왕복, 375·320px와 가로 667x375 배치 확인.
- 앱 내 브라우저: 1분 넘게 연속 재생, 곡 끝에서 다음 곡 자동 전환, 이전/다음·일시정지·볼륨·음소거 확인.

### 미검증 항목

- 실제 스피커 소리, Safari·iOS·Android 실기기. iOS는 웹에서 볼륨을 바꿀 수 없어 슬라이더가 듣지 않을 수 있다(음소거는 가능).

---

## v3.4.1 - 2026-11-13

### 목표

- 석상을 색 없이 조각한 돌로 그리는 재질을 시험할 수 있게 한다. 기본 동작(Paint 텍스처)은 그대로.

### 변경 사항

- 신규 `src/components/castle/sculpt.ts`: `VITE_STATUE_FINISH=sculpt`일 때 텍스처 석상은 텍스처 밝기만 남긴 회색 맵을 명암(map)과 새김(bumpMap)으로 쓰는 조각 재질, 텍스처 없는 메시(형태로 깎은 머리·목)는 멤버 색 없는 맨 돌(`plainStone`). 회색 맵 평균을 맞춰 두 재질의 돌 밝기가 같다. 같은 텍스처는 한 번만 변환(WeakMap).
- `Statue.tsx`: 위 재질 선택. 설정이 없으면 기존과 같다.

### 변경 파일

- `src/components/castle/sculpt.ts`(신규), `src/components/castle/Statue.tsx`, `planning/castle/statues-20261113.md`

### Verification

- `tsc -b`, `npm run build`: PASS.

### 미검증 항목

- 화면 전부(사용자 확인 예정): 조각 재질 명암·새김 정도, 윤타미 조각 머리.

---

## v3.4.0 - 2026-11-13

### 목표

- 멤버 석상을 임시 도형 대신 3D 모델(GLB)로 그릴 수 있게 하고, 석상을 앞뒤좌우에서 보는 카메라(석상 둘러보기·3인칭 회전)를 넣는다. 서버 프로토콜·운영 데이터는 그대로(`modelUrl`은 여전히 `null`).

### 변경 사항

- `Statue.tsx`: `modelUrl`이 있으면 GLB(높이 2.4m, 받침대 위). 재질은 Paint 텍스처 → 정점 색 → 돌 순, 발광·반짝임은 공통. 불러오기 실패 시 임시 도형(에러 경계). 돌 색에 멤버 색 25%(`STONE_TINT`).
- 석상 둘러보기: 석상 앞 F(모바일 버튼) → 석상 중심 궤도, 드래그 회전·휠 확대, 움직이거나 F·Esc·층 이동·석상에서 멀어지면 끝. 계산은 신규 `castle/orbit.ts`.
- 3인칭 회전: 마우스·모바일 드래그로 `look.yaw`만큼 꾸로 중심 회전, 이동도 그 yaw 기준. yaw 0이면 기존 구도.
- 카메라 상자 `FloorDef.cameraBox`: B1 복도 벽·천장, B2 방 안쪽. B3는 제한 없음.
- mock 전용 `VITE_MOCK_STATUE_MODELS`·`VITE_MOCK_STATUE_VARIANT`로 `public/castle/statues/{slug}{variant}.glb` 시험. 그 폴더는 `.gitignore`.

### 변경 파일

- `src/castle/`: `floors.ts`, 신규 `orbit.ts`
- `src/components/castle/`: `Statue.tsx`, `FollowCamera.tsx`, `CastleCanvas.tsx`, `CastleGame.tsx`, `Player.tsx`, `castlePresentation.ts`, `ui/LookPad.tsx`, `ui/LanternPrompt.tsx`
- `src/api/mockDb.ts`, `.gitignore`, `planning/castle/statues-20261113.md`(이어받기 문서)

### Verification

- `tsc -b`, `npm run build`: PASS.
- `orbit.ts`를 esbuild로 묶어 Node에서 확인: yaw 0 = 기존 구도, B1 석상 뒤 감상 카메라가 x −5.7(벽 안쪽)에서 멈춤(상자 없으면 −8.25), 각도·확대 한계.

### 미검증 항목

- 화면 전부(사용자 확인 예정): 둘러보기·3인칭 회전 조작감, B1 벽 근처 카메라, 모바일 드래그, GLB 석상 크기·재질·발광, 물들이기 비율.

---

## v3.3.0 - 2026-11-11

### 목표

- 무한성 `/castle` 마감 묶음 5개(B2 등 색, 데스크톱 거울 바닥, 발밑 그림자, 달리기 먼지, B3 검사 전시 가독성)와 등롱 바치기 순간의 연출. 서버 프로토콜·사운드·GLB·각성 표현(AwakeAura)·해치 문짝은 그대로.

### 변경 사항

- 등롱 연출: 타이밍·곡선은 순수 함수 `castle/offering.ts`(`flightPose`·`statueFlash`·`ripple`·`pillar`). 이벤트는 store가 쌓는다 — 내 `lantern:offer` ack 성공(`mine`, 연장 포함, 실패·제한 응답은 없음) / `lantern:count`로 수가 늘었을 때(`other`). 입장 snapshot은 연출 없음. 내 바치기의 뒤이은 방송은 수가 같아 중복 재생되지 않는다. 밝기 단계(1/5/20/50)를 넘으면 `tierUp`.
- `mine`: lantern.glb(발치 등롱과 같은 지오메트리, `useLanternGeometry`)가 머리 위에서 호를 그리며 1.05초 동안 석상 앞 첫 줄 자리로 날아가 내려앉는다(종이는 멤버 색). 내려앉는 순간 석상 몸 발광·기존 광원 세기·도달 거리·발치 빛 번짐이 튀었다가 단계 값으로 돌아오고 바닥에 멤버 색 파동. `other`: 날아가는 등롱 없이 반짝임+파동. `tierUp`: 더 센 반짝임 + 빛기둥 + 큰 파동. 후광·고리 없음, 새 광원 없음. 연출이 끝나면 그룹을 숨겨 draw call이 남지 않고, 입력은 막지 않는다.
- B2: 매달린 종이등(emissive 1.6 → 0.75, 색 낮춤)·석등 불창(2.2 → 1.0)이 ACES 뒤에도 주황빛 크림으로 보인다.
- `isLowSpec()`: 터치 기기만 저사양. 1배율 데스크톱 모니터도 B3 반사·블룸 풀 해상도.
- 발밑 그림자: 기존 단색 원 → 가장자리가 흐린 검은 평면(glowTexture, 공용 재질 1벌). 해치 낙하 중 내 그림자 숨김, 1인칭은 몸과 함께 숨김.
- 달리기 먼지: 걷기 속도+0.3m/s를 넘을 때만 발뒤에서 일어나는 Points 1개(최대 48, 수명 0.7초). 다 가라앉으면 숨김. 저사양은 끔.
- B3 전시: 검사·칼·옷걸이·돌판을 1.45배(`B3_EXHIBIT_GROW`). 아래에서 붉은 빛(광원 2개 + 발밑 붉은 번짐 InstancedMesh 1개). 걷기 영역에 걸치는 쓰러진 검사 2기에 충돌 박스 추가.

### 변경 파일

- `src/castle/`: `store.ts`, `session.ts`(applyOffer에 바친 위치 전달), `quality.ts`, `floors.ts`(B3 blockers·`B3_EXHIBIT_GROW`), 신규 `offering.ts`
- `src/components/castle/`: `CastleCanvas.tsx`, `Statue.tsx`, `LanternRing.tsx`(`useLanternGeometry`·`PAPER_GLOW` export), `Player.tsx`, `Oni.tsx`, 신규 `OfferFx.tsx`
- `src/components/castle/floors/`: `SceneB2.tsx`, `B3Exhibit.tsx`

### Verification

- `npm run build`: PASS.
- headless Chrome(1280×800, dpr 2), 로컬 백엔드 연결 상태: B1에서 Space → 날아가는 등롱·반짝임·파동(연장 ack), 다른 게스트 소켓의 바치기로 4→5 단계 상승(반짝임·빛기둥·큰 파동, 등롱 없음), 내 바치기로 4→5 단계 상승(등롱 → 빛기둥). B2 등 색, B3 전시 크기·붉은 빛·충돌, 달리기에서만 먼지, 원격 꾸로 발밑 그림자.

### 미검증 항목

- 해치 낙하 중 그림자 숨김(화면 캡처 없음), 1인칭에서 날아가는 등롱(석상이 시야 밖이라 파동 가장자리만 확인), B2·B3 석상에서의 연출, 실제 1배율 모니터·실기기 프레임레이트.

---

## v3.2.0 - 2026-11-11

### 목표

- 무한성 `/castle` 업그레이드 1차(계획서 `grx-back/docs/design/castle-courtyard-20261110/upgrade-20261111.md`의 충돌·조명·거울 바닥·층 이동 연출·1/3인칭·배경 디테일·UI). 사운드·이모트·석상 모델·서버 프로토콜은 범위 밖.

### 변경 사항

- 충돌: `FloorDef.blockers`(원·박스, 몸 반지름 0.3m 포함)와 `walkAreaOf(floor, statues)`. 석상은 배치 결과로 자동 등록(반지름 0.8×scale, 떠 있는 석상 제외). `isWalkable` = 걷기 영역 안 && 막힌 곳 아님, 축별 미끄러짐 유지. 막힌 곳 안에 세워지면 걷기 영역 안에서 빠져나올 수 있다.
- B2 배치: 장식 수치(`B2_PILLARS`·`B2_LANTERN_PATH`·`B2_SCREENS`·`B2_DAIS`·`B2_HATCH`)를 floors.ts로 옮겨 장면과 충돌이 같은 값을 쓴다. 상현 석상은 통로를 사이에 두고 짝지어 방 가운데(z -16, x ±8.5, scale 2).
- 조명·후처리: 등롱 단계별 광원 도달 거리·발치 빛 번짐(가산 혼합 평면) 추가, 단계 변화는 보간. 블룸 → ACES 톤 매핑 → 층별 색감(`FloorDef.grade`, 자체 GradeEffect) → B3만 색수차 → 비네트. B3 불티·먼지 Points 1개. 저사양 판정 `isLowSpec()`(터치 기기 또는 devicePixelRatio < 1.5) 하나로 블룸 해상도·MSAA·입자 수·거울 반사를 낮춘다.
- B3 거울 바닥: 단과 둘레 허공을 반지름 42m 반사면 하나(`MeshReflectorMaterial`, 512 + blur, 가장자리로 투명)로. 저사양은 광택 재질.
- 층 이동 연출: 트리거에 `effect`(stairs·hatch·return). 시각표는 `castle/transition.ts` 하나를 DOM·3D가 같이 읽는다. 계단=카메라 하강+암전→장지문 열림, 해치=다다미 4장이 차례로 뒤집힘→낙하→붉은 페이드→착지 흔들림, 복귀=공간이 반 바퀴씩 회전. 시간으로만 진행하므로 서버 ack 지연·실패에도 화면이 멈추지 않는다.
- 1인칭/3인칭: V 키·HUD 버튼, localStorage 저장. 1인칭은 내 몸 숨김·눈높이 1.3m, 데스크톱 포인터 락(정보 창이 뜨면 해제), 모바일 오른쪽 절반 드래그. 이동은 카메라 yaw 기준(`toWorld`, 3인칭 yaw 0 → 기존과 같음). 전송 `[x,z,rotY,speed]`는 그대로.
- 배경: B1 장지문 벽·초롱·입구 뒤로 이어지는 복도, 난간 살·천장 보 인스턴싱. B2 다다미 줄눈(구멍 뚫린 바닥)·해치 구덩이·기둥 숲·석등 길·병풍·높은 단. B3 거꾸로 떠서 도는 방·계단 조각, 패배한 검사 전시(이름 없는 석화 형상·부러진 칼·빈 겉옷·민무늬 가면, 회색 돌). 텍스처 파일 없이 캔버스 생성.
- UI: 입장 화면·성 선택·HUD·등롱 힌트·각성 알림·층 배너에 금선 장식과 `starting:` 진입 전환. 기존 문구·기능 유지(추가 문구: 시점 버튼, 1인칭 클릭 안내).

### 변경 파일

- `src/castle/`: `floors.ts`, `movement.ts`, `input.ts`, `brightness.ts`, `session.ts`(look 필드만), 신규 `transition.ts`·`quality.ts`·`view.ts`
- `src/components/castle/`: `CastleCanvas.tsx`, `CastleGame.tsx`, `FollowCamera.tsx`, `Player.tsx`, `Statue.tsx`, `castlePresentation.ts`, 신규 `ColorGrade.tsx`
- `src/components/castle/floors/`: `FloorScene.tsx`, `SceneB1.tsx`, `SceneB2.tsx`, `SceneB3.tsx`, `sceneParts.tsx`, 신규 `B3Exhibit.tsx`
- `src/components/castle/ui/`: `FloorTransition.tsx`, `Hud.tsx`, `EntryScreen.tsx`, `HallPicker.tsx`, `LanternPrompt.tsx`, `AwakenToast.tsx`, 신규 `LookPad.tsx`

### Verification

- `npm run build`: PASS. 테스트 스크립트 없음 — 충돌·도달 거리는 임시 스크립트(22항목)로 확인: B2 기둥·석상·해치 테두리 차단, 세 층 스폰 통과, 석상 정면 충돌 위치에서 등롱·정보 판정 유지(B1·B2·B3), 미끄러짐, 막힌 곳 탈출.
- headless Chrome(1280×800, dpr 2/모바일 에뮬레이션)으로 입장 화면, B1·B2·B3 3인칭, B1·B2 1인칭, 계단·해치·복귀 연출 중간 프레임, B3 저사양(모바일) 확인.

### 미검증 항목

- 서버 ack 정상 경로: 확인 실행 중 로컬 게스트 생성 제한에 걸려 모든 실행이 "다시 연결하는 중" 상태였다(연출이 ack 없이 끝까지 진행되는 것은 확인).
- 등롱 단계 1~4의 빛 번짐·광원 차등(로컬 등롱 수 0), 각성 알림 진입 전환, 실제 포인터 락 마우스 회전·모바일 드래그, 실기기 프레임레이트·draw call 수치.

---

## v3.1.0 - 2026-11-10

### 목표

- 무한성 3D 실시간 공간 `/castle` MVP 프론트엔드. PoC를 grx 구조로 이식하고(PoC 폴더는 이식 후 정리), WebSocket 계약은 `grx-back/docs/design/castle-courtyard-20261110/api.md`(승인본)를 따른다.

### 변경 사항

- `/castle` 라우트를 Layout 밖에 lazy route로 추가했다. three.js·socket.io는 `CastlePage` 청크에만 들어간다(메인 청크 +1.3kB). 내비게이션 메뉴 링크는 추가하지 않았다.
- 데이터 계층 `src/castle/`: api.md §3 계약을 그대로 옮긴 `protocol.ts`, 전송 인터페이스와 구현 2개(socket.io / `VITE_MOCK=true` 로컬 mock), React 밖 store, 세션(입장·층 이동·등롱·10Hz 위치 전송·재연결 복구), 층 정의, 이동, 보간, 밝기, 입력, 게스트 토큰, 사운드 자리.
- 화면 `src/components/castle/`: PoC 3개 층 장면, 오니·석상·카메라, 블룸·비네트·입자, 입장 화면(닉네임·뿔 색·성), HUD, 등롱 힌트, 층 이동 연출, 각성 알림, 모바일 조이스틱.
- REST `GET /api/castle/statues`·`/api/castle/halls`를 `client.ts`·`mockDb.ts`·`hooks/useCastle.ts`에 추가했다.
- 의존성: `three@0.169.0`, `@react-three/fiber@8.17.10`, `@react-three/drei@9.114.0`, `@react-three/postprocessing@2.19.1`, `socket.io-client@4.8.1`, `@types/three@0.169.0`(dev). 버전 고정.
- 설계 문서: `docs/render/castle-20261110/`.

### 변경 파일

- `package.json`, `package-lock.json`
- `src/router.tsx`, `src/api/types.ts`, `src/api/client.ts`, `src/api/mockDb.ts`
- `src/hooks/useCastle.ts`, `src/pages/CastlePage.tsx`
- `src/castle/*` (13개), `src/components/castle/**` (19개)

### Verification

- `npm run build`: PASS. 메인 청크 490.09kB(이전 488.79kB), `CastlePage` 청크 982.68kB(gzip 268kB). 메인 청크에 WebGLRenderer·engine.io 없음.
- `VITE_MOCK=true` dev 서버 + headless Chrome(Metal, 60fps) 자동 조작: 금칙어 닉네임 거절 후 입장 화면 복귀·문구 표시, B1 신입 석상 등롱 바치기(0→1)·재바치기 시 "7일 연장"(수 유지), B1→B2→B3→B1 층 이동 모두 PASS.

### 미검증 항목

- 실제 백엔드(socket.io) 연결: 서버가 아직 없어 join·재연결·`session:end`·`connect_error` 경로와 다른 사람 보간 렌더링은 실행해 보지 못했다.
- 방송 각성 알림(mock 라이브 데이터에 방송 중 멤버가 없었다), 모바일 실기기 조이스틱, 저사양 기기 프레임.

## v3.0.1 - 2026-10-23

### 목표

- 콘텐츠 아카이브의 멤버 선택 목록에 현재 활동 멤버만 표시한다.

### 변경 사항

- 과거 멤버 16명을 담은 정적 목록과 콘텐츠 참여자에서 멤버를 재추가하는 경로를 제거했다.
- `/members` 응답의 `isActive` 멤버만 선택 목록에 표시한다. 멤버 로딩 중에는 `전체`만 표시하고, 선택된 멤버가 활동 목록에서 빠지면 전체 화면을 표시한다.

### 변경 파일

- `src/components/contents/ContentsArchiveWall.tsx`

### Verification

- `npm run build`: PASS
- `git diff --check`: PASS

### 미검증 항목

- 운영 API를 연결한 실제 화면과 `dev:mock` 데이터는 이 변경에서 검증하지 않았다.
## v3.0.0 - 2026-08-01

### 목표

- 종료된 삼국지 이벤트 페이지와 전용 데이터 흐름을 프론트엔드에서 완전히 제거한다.

### 변경 사항

- `/samgukji` 라우트와 데스크톱·모바일 메뉴 항목을 제거했다.
- 삼국지 페이지, 컴포넌트, 표현 로직, 정적 공약 데이터, 도전미션 API·Query hook·mock·타입과 전용 카운트업 hook을 제거했다.
- 삼국지 전용 배경 이미지와 전용 CSS를 제거했다.
- 캘린더의 과거 일정 문구, HISTORY 메달 기능, 일반 멤버·LIVE 데이터 흐름은 보존했다.

### Verification

- TypeScript project build: PASS
- Vite production build: PASS
- 삼국지·도전미션 런타임 참조: 0건

---

## v2.4.6 - 2026-07-31

### 목표

- 팬아트를 주요 메뉴에 노출하면서 데스크톱 내비게이션을 과밀하지 않게 정리한다.

### 변경 사항

- 데스크톱은 `CONTENTS`, `HISTORY`, `NOTICE`를 접근 가능한 `MORE` 메뉴로 묶고 `FANART`를 주요 메뉴에 추가했다.
- 모바일은 중첩 메뉴 없이 8개 목적지를 기존 2열 메뉴에 직접 노출한다.
- `MORE`는 경로 활성 상태, 바깥 클릭, `Escape`, 경로 변경 닫기를 지원한다.

### Verification

- TypeScript project build: PASS
- Vite production build: PASS

---

## v2.4.5 - 2026-07-30

### 목표

- 도전미션 교체로 초기화된 모야의 현재 SOOP 수치에 이전 미션 누적액 150,288개를 이월한다.

### 변경 사항

- 계정별 고정 이월액을 삼국지 정적 데이터 SSoT에 추가했다.
- API 스냅샷을 소비할 때 순수 보정 함수를 한 번 적용해 모야의 현재 수치에 150,288개를 더한다.
- 보정된 수치를 전체 합계, 공약 달리기, 실시간 순위, 선택 멤버 공약 달성 판정에 공통으로 사용한다.

### Verification

```bash
npm run build
```

- Result: PASS
- 모야 SOOP 원본 120개에 이월액 150,288개를 한 번 더한 결과가 150,408개인지 집중 확인.

---

## v2.4.4 - 2026-07-24

### 목표

- 삼국지 현황의 공약 달리기 위에 전체 별풍선 합계로 판정하는 누적 공약을 표시한다.

### 변경 사항

- 전체 누적 100만·200만 공약 두 건과 별도 후원 리워드 한 건을 정적 데이터로 추가했다.
- 기존 `누적 API`와 동일한 전체 별풍선 합계로 대기·진행·달성 상태를 자동 계산한다.
- 후원 리워드는 공약 상태 없이 점선 카드로 분리해 공약과 혼동되지 않게 표시한다.

### Verification

```bash
npm run build
```

- Result: PASS
- `npm run dev:mock` `/samgukji`: 전체 113.6만 기준 100만 공약 달성, 200만 공약 진행 중 표시와 별도 단체 방셀 보상 배치 확인.

---

## v2.4.3 - 2026-07-24

### 목표

- 삼국지 공약 그리드에 `소심해`를 제외한 전체 로스터가 노출되도록 멤버 URL 맵과 제외 목록을 정합화한다.
- 누적 공약 목표와 저장된 별풍선 수치를 비교해 달성 상태와 달성일을 자동 계산한다.

### 변경 사항

- 공약 게시물 URL 맵에 누락된 로컬·운영 로스터 멤버를 `'#'` placeholder로 추가했다.
- 개인/특별 공약 분류와 수동 상태를 제거하고, `targetCount` 기반 누적 공약 모델로 단순화했다.
- 꾸티뉴의 기존 공약을 10만~100만 구간 누적 공약 10개로 교체했다.
- 난워니의 5만~1000만 구간 누적 공약 11개를 추가했다.
- 난워니 공약을 최신 이미지 기준 5만~1000만 누적 공약 11개로 교체했다.
- 다뮤의 기존 임시 공약을 5만~50만 구간 누적 공약 8개로 교체했다.
- 야무지의 기존 임시 공약을 기본 8개와 조건부 4개, 총 12개 누적 공약으로 교체했다.
- 엔쥬의 10만~100만 구간 누적 공약 10개를 추가했다.
- 김옥독의 5만~100만 구간 누적 공약 9개를 추가했다.
- 리카의 기존 임시 공약을 5만~100만 구간 누적 공약 11개로 교체했다.
- 임민트의 10만~100만 구간 누적 공약 7개를 추가했다.
- 란다의 10만~50만 구간 누적 공약 7개를 추가했다.
- 모야의 10만~100만 구간 누적 공약 8개를 추가했다.
- 바먀의 5만~100만 구간 누적 공약 11개를 추가했다.
- 윤타미의 5만~50만 구간 누적 공약 8개를 추가하고 서버 후원 순위 보상은 제외했다.
- 서라0의 이미지에 노출된 7만~25만 구간 누적 공약 6개를 추가했다.
- 냥쏘의 5만~100만 구간 누적 공약 8개를 추가했다.
- 딴딴2당의 10만~100만 구간 누적 공약 8개를 추가했다.
- 선택 멤버의 저장된 `balloonTotal`과 목표를 비교해 상태를 계산하고, 달성 시 `updatedAt` 날짜를 표시한다.
- 공약 모달을 목표 구간·공약 내용·상태의 3단 정보 계층으로 재배치하고 카드 간격을 줄여 목록 가독성을 높였다.
- 멤버별 공약을 목표값 오름차순으로 정렬해 같은 목표 공약이 연속해서 표시되도록 했다.

### Verification

- `npm run build` PASS.
- `npm run dev:mock` `/samgukji`: 꾸티뉴 48만 기준 10~40만 달성, 50~100만 진행 중 표시 확인.
- `npm run dev:mock` `/samgukji`: 난워니 5.5만 기준 5만 달성, 10만 이상 진행 중 표시 확인.
- `npm run dev:mock` `/samgukji`: 갱신된 난워니 공약 11개가 5만~1000만 오름차순으로 표시됨을 확인.
- `npm run dev:mock` `/samgukji`: 다뮤 2.1만 기준 5만~50만 공약 8개가 모두 진행 중으로 표시됨을 확인.
- `npm run dev:mock` `/samgukji`: 야무지 26만 기준 10·15·20만 공약 달성, 30만 이상 진행 중 표시 확인.
- `npm run dev:mock` `/samgukji`: 엔쥬 14만 기준 10만 공약 달성, 20만 이상 진행 중 표시 확인.
- `npm run dev:mock` `/samgukji`: 김옥독 3.3만 기준 5만~100만 공약 9개가 모두 진행 중으로 표시됨을 확인.
- `npm run dev:mock` `/samgukji`: 리카 9.2만 기준 5만 공약 달성, 10만 이상 진행 중 표시 확인.
- `npm run dev:mock` `/samgukji`: 임민트 8천 기준 10만~100만 공약 7개가 모두 진행 중으로 표시됨을 확인.
- `npm run dev:mock` `/samgukji`: 모야 0개 기준 10만~100만 공약 8개가 모두 진행 중으로 표시됨을 확인.
- `npm run dev:mock` `/samgukji`: 바먀 0개 기준 5만~100만 공약 11개가 모두 진행 중으로 표시됨을 확인.
- `npm run dev:mock` `/samgukji`: 윤타미 0개 기준 누적 공약 8개만 모두 진행 중으로 표시되고 순위 보상이 제외됨을 확인.
- `npm run dev:mock` `/samgukji`: 서라0 0개 기준 7만~25만 공약 6개가 모두 진행 중으로 표시됨을 확인.
- `npm run dev:mock` `/samgukji`: 냥쏘 4.7만 기준 5만~100만 공약 8개가 모두 진행 중으로 표시됨을 확인.
- `npm run dev:mock` `/samgukji`: 딴딴2당 0개 기준 10만~100만 공약 8개가 모두 진행 중으로 표시됨을 확인.
- 란다 공약 목표값 `10, 15, 20, 25, 30, 40, 50만` 오름차순 및 7개 항목 확인.
- 야무지 목표 표시 순서 `10, 10, 15, 15, 20, 20, 30, 30, 50, 60, 70, 100만` 확인.
- 데스크톱 기본 viewport와 모바일 390×844에서 목표 구간, 긴 공약명, 상태 배지 배치 확인.

### 미검증 항목

- 현재 mock 로스터에 란다가 없어 란다 공약 모달은 mock 화면에서 검증하지 못했다.

---

## v2.4.2 - 2026-07-13

### 목표

- members 페이지 푸터 정리 — 사용자 결정으로 members는 푸터 없는 페이지로 확정. (grx_merged v2.9.4와 동일)

### 변경 사항

- `Layout`이 `/members`에서 `SiteFooter` 렌더링 생략(캐슬 씬의 fixed 래퍼 뒤에 깔려 보이지 않던 죽은 DOM 제거). `MemberCastleScene`은 푸터를 렌더링하지 않음. 타 라우트는 기존대로.

### Verification

- `npm run build` PASS. dev(5174): /members `footer` 0개·씬 정상, /live 푸터 정상.

---

## v2.4.1 - 2026-07-13

### 목표

- 목록성 이미지 lazy loading으로 첫 진입 요청 수·전송량 절감(트래픽 절감 1단계). hero·모달 대표 이미지 제외. (grx_merged v2.9.3과 동일 적용)

### 변경 사항

- `loading="lazy" decoding="async"` 추가: `ContentsArchiveWall`(스토리 아바타·피드·그리드 아바타·그리드 타일 — 게시물 라이트박스 이미지는 제외), `YoutubeFeed`, `NoticePreview`, `LiveStatusPanel`, `LiveCard`.
- `MemberModal` 대표 이미지 `eager` 전환.

### Verification

- `npm run build` PASS. dev(5174) /contents 실측: img 24개 전원 lazy, 첫 진입 fetch 21/24(뷰포트 인접분만).

---

## v2.4.0 - 2026-07-13

### 목표

- grx_merged에서 완성한 members 페이지(무한성 캐슬 씬)를 이식해 기존 플립 카드 그리드 페이지를 교체한다.

### 변경 사항

- **members 페이지 전면 교체**: `MembersPage`가 `MemberCastleScene`(GSAP ScrollSmoother 기반 시네마틱 수직 씬)을 렌더링. 마스터 대형 포토 + 상현/하현/NEW 티어 씬·카드 그리드, 순위 필 뱃지, 카드 호버 글로우, 스크롤 스태거 리빌, 티어별 불씨 파티클(상현 웜톤/하현 쿨톤/NEW 골드톤), 클릭 시 중앙 모달(이미지 좌 + 정보 우, 슬라이드 스태거 진입, 백드롭/×/ESC 닫기) 포함.
- **NEW 티어 지원**: 기존 페이지가 렌더링하던 NEW 멤버(7명)가 사라지지 않도록 `MEMBER_TIER_META`에 NEW 티어(골드 `#f5c451`)를 추가한 버전으로 이식(grx_merged에도 동일 반영).
- **Lenis ↔ ScrollSmoother 충돌 방지**: `Layout.tsx`의 Lenis 초기화를 `/members`에서 건너뛰고(파괴), 라우트 전환 스크롤 초기화도 `/members`는 `window.scrollTo`로 분기. 그 외 라우트는 기존 Lenis 유지. GA4·`castle-background-route` 토글 등 이 레포 고유 로직은 보존.
- **CSS 이식(선별)**: `global.css`에 `.members-route` 3규칙 + 캐슬 씬 블록(602줄, 기존 `.members-page-wrap` 기본 규칙 대체) + 모달 진입 keyframes 2종 + 768px `.members-page-wrap` 패딩을 삽입. 이 레포 고유의 캘린더/인트로/타이틀 diff는 건드리지 않음. 구 플립 카드 CSS(`.members-grid`·`.member-card-wrap` 등)는 grx_merged와 동일하게 잔존(별도 정리 과제).
- **삭제**: `MemberCard.tsx`, `MemberRankSection.tsx`(구 페이지 전용, 참조 0). `MemberModal.tsx`·`memberPresentation.ts`는 grx_merged 최신본으로 교체(ESC 닫기, `splitHashTags`/`getMemberSummary`/`MEMBER_TIER_META` 공용화).

### 변경 파일

- `src/pages/MembersPage.tsx` (교체)
- `src/components/members/MemberCastleScene.tsx` (신규)
- `src/components/members/MemberModal.tsx` (교체)
- `src/components/members/memberPresentation.ts` (교체)
- `src/components/members/MemberCard.tsx` (삭제)
- `src/components/members/MemberRankSection.tsx` (삭제)
- `src/components/Layout.tsx`
- `src/styles/global.css`

### Verification

- `npm run build` PASS.
- dev 서버(5174) 확인: 마스터 + 상현 3·하현 5·NEW 7 = 16명 카드 전원 렌더링, 티어 타이틀 상현/하현/NEW, body에 `members-route`·`castle-background-route` 공존, ScrollSmoother 래퍼 마운트, 모달 오픈(꾸티뉴)/ESC 닫기 정상.

### 미검증 항목

- 실기기 스크롤 모션(리빌·패럴랙스)과 모바일 반응형은 수동 확인 권장.

---

## v2.3.4 - 2026-06-27

### 목표

- Contents memberGrid 이미지를 클릭하면 인스타 게시물처럼 오버레이 팝업으로 크게 볼 수 있게 한다.

### 변경 사항

- memberGrid 타일 클릭 동작을 외부 링크 열기에서 내부 게시물 오버레이 열기로 변경했다.
- 오버레이에 이미지, 제목, 날짜, 참여 멤버, 태그, 원본 게시물 열기 버튼을 표시한다.
- ESC, 닫기 버튼, 배경 클릭으로 팝업을 닫고, 팝업 표시 중 body 스크롤을 잠근다.
- Lenis 환경에서 팝업 내부 스크롤이 안정적으로 동작하도록 `data-lenis-prevent`를 적용했다.

### 변경 파일

- `src/components/contents/ContentsArchiveWall.tsx`
- `src/components/contents/ContentsArchiveWall.module.css`

### Verification

- `npm run build`: PASS
- Chrome + `npm run dev:mock -- --host 127.0.0.1 --port 4174`: PASS
  - `/contents`에서 `야무지` 선택 후 memberGrid 첫 타일 클릭
  - `role="dialog"` 오버레이 생성, 제목과 이미지 표시 확인
  - ESC 입력 시 오버레이 제거 및 body overflow 복원 확인

### 미검증 항목

- 운영 도메인 직접 Chrome 조작은 보안 정책상 차단되어 로컬 mock에서 검증했다.

## v2.3.3 - 2026-06-27

### 목표

- Contents story rail에서 일반 스트리머 클릭과 드래그 후 첫 클릭 필터링이 모두 동작하도록 수정한다.

### 변경 사항

- story rail의 pointer capture를 pointerdown 즉시 적용하지 않고, 실제 드래그 임계값을 넘긴 뒤에만 적용하도록 변경했다.
- 드래그로 생성될 수 있는 click 차단은 같은 pointer 시퀀스에서만 동작하도록 제한했다.
- 초기 상태나 HMR 상태 보존 케이스에서 모든 클릭이 차단되지 않도록 suppress 조건에 유효 시퀀스 검사를 추가했다.

### 변경 파일

- `src/components/contents/ContentsArchiveWall.tsx`

### Verification

- Chrome + `npm run dev:mock -- --host 127.0.0.1 --port 4174`: PASS
  - 일반 클릭: `야무지` 선택, `@야무지`, `4 posts` 확인
  - 드래그: story rail `scrollLeft 0 → 380` 확인
  - 드래그 후 첫 클릭: `다뮤` 선택, `@다뮤`, `2 posts` 확인

### 미검증 항목

- 모바일 터치 체감은 수동 확인 필요

## v2.3.2 - 2026-06-27

### 목표

- Contents 페이지의 story rail에서 스트리머 항목이 많을 때 마우스 드래그로 가로 이동할 수 있게 한다.

### 변경 사항

- story rail에 pointer drag 기반 `scrollLeft` 제어를 추가했다.
- 드래그 후 발생하는 click은 한 번 차단해 의도하지 않은 스트리머 선택을 방지했다.
- 드래그 중 커서와 텍스트 선택 방지 스타일을 추가했다.

### 변경 파일

- `src/components/contents/ContentsArchiveWall.tsx`
- `src/components/contents/ContentsArchiveWall.module.css`

### Verification

- `npm run build`: PASS
- `npm run dev:mock -- --host 127.0.0.1 --port 4174`: PASS
  - `/contents` story rail overflow 확인: `scrollWidth 1349 > clientWidth 760`
  - 마우스 드래그 후 `scrollLeft 0 → 380`
  - 드래그 후 선택 상태는 `전체` 유지

### 미검증 항목

- 모바일 터치 스크롤 체감은 수동 확인 필요

## v2.3.1 - 2026-06-25

### 목표

- Members 페이지의 무한성 배경을 Live, History, Contents, Notice, Calendar 페이지에도 동일하게 적용한다.

### 변경 사항

- 배경 활성화 책임을 Members 페이지의 개별 effect에서 공통 Layout의 라우트 판별로 이동했다.
- 대상 라우트에서 무한성 배경을 본문 위로 노출하고 vignette를 숨기는 기존 Members 배경 상태를 공유한다.
- Contents 페이지의 불투명 최상위 배경을 투명하게 변경해 공통 무한성 배경이 보이도록 했다.

### 변경 파일

- `src/components/Layout.tsx`
- `src/pages/MembersPage.tsx`
- `src/styles/global.css`
- `src/components/contents/ContentsArchiveWall.module.css`

### Verification

- `npm run build`: PASS
- 로컬 브라우저 확인:
  - `/members`, `/live`, `/history`, `/contents`, `/notice`, `/calendar`에서 `castle-background-route` 적용
  - 대상 페이지에서 body와 Contents 최상위 배경이 투명하고 `.bg-castle`이 동일한 레이어로 노출됨
  - 비대상 `/lika`에서 공통 배경 클래스가 제거되어 기존 동작 유지

### 미검증 항목

- 실제 API 데이터가 모두 로드된 이후의 전체 페이지 스크롤 구간

## v2.3.0 - 2026-06-25

### 목표

- 인트로 진행 중 페이지를 고정하고, 라이브 상태·멤버 이미지 로딩 비용을 줄인다.

### 변경 사항

- 단일 Lenis 인스턴스 핸들을 `src/utils/lenisInstance.ts`로 분리해 Layout과 IntroGate가 부드러운 스크롤을 일시정지·재개하도록 했다(자식 effect 선실행 순서를 stopped 플래그로 보정).
- IntroGate 표시 중 스크롤을 멈추고, 인트로 종료 시 메인을 최상단에서 시작한다. HomeHero 정리.
- 라이브 상태를 마운트 시 1회만 페칭하도록 `useLive`를 조정하고, 멤버 이미지를 lazy-load로 전환했다.

### 변경 파일

- `src/utils/lenisInstance.ts` (신규)
- `src/components/Layout.tsx`
- `src/components/home/IntroGate.tsx`
- `src/components/home/HomeHero.tsx`
- `src/components/home/MemberSlider.tsx`
- `src/components/members/MemberCard.tsx`
- `src/components/members/MemberModal.tsx`
- `src/components/common/ScheduleCard.tsx`
- `src/hooks/useLive.ts`
- `src/styles/global.css`

### Verification

- 빌드·런타임 미실행 (구조 동기화 루프가 커밋 `03fc4bf`, `4d3b54c` 기준으로 자동 기록)

### 미검증 항목

- 인트로 freeze 동작, 멤버 이미지 lazy-load 체감, 라이브 마운트 1회 페칭의 실제 동작은 미검증

## v2.2.0 - 2026-06-23

### 목표

- History 메달 카드의 참가 멤버 텍스트를 오래 호버하면 참가 스트리머의 프로필을 시각적으로 확인할 수 있게 한다.

### 변경 사항

- History의 멤버 이름을 Member 응답의 `personalColor`, Notice 응답의 `streamer.avatar`와 결합하는 순수 표현 로직을 추가했다.
- `.medal-card`에 약 0.5초간 호버하면 원형 아바타와 멤버 색상 이름표를 포털 툴팁으로 표시한다.
- `.medal-card-detail`을 제거하고 참가자 정보는 카드 호버 툴팁에서만 제공한다.
- 메달 숫자 UI를 `public/img/icons/gold.png`, `silver.png`, `bronze.png` 이미지로 교체했다.
- 메달 이미지를 확대하고 카드 제목 크기를 줄였다.
- 스트리머 툴팁은 카드 중앙이 아니라 호버 중인 마우스 위치를 기준으로 표시한다.
- Notion History 데이터베이스의 `image` 속성을 History API 계약에 추가했다.
- 이미지가 있는 메달 카드는 클릭 또는 Enter/Space 입력 시 Y축 flip 애니메이션으로 전환된다.
- 카드 뒷면은 해당 경기의 팬아트 이미지를 전체 영역에 표시한다.
- 가로 슬라이더 overflow에 툴팁이 잘리지 않도록 화면 좌표 기반으로 배치한다.
- 키보드 포커스에서는 지연 없이 툴팁을 표시하고, 데이터가 매칭되지 않으면 기존 멤버 텍스트만 유지한다.

### 변경 파일

- `src/pages/HistoryPage.tsx`
- `src/components/history/AchievementCard.tsx`
- `src/components/history/CardSlider.tsx`
- `src/components/history/historyPresentation.ts`
- `src/styles/global.css`
- `src/api/types.ts`
- `src/api/mockDb.ts`
- `../backend/src/modules/history/history.service.ts`

### Verification

- 사용자 요청에 따라 실행하지 않음

### 미검증 항목

- 빌드, 운영 데이터 기반 멤버 이름 매칭, 실제 호버 지연과 팝오버 위치는 미검증

## v2.1.1 - 2026-06-23

### 목표

- Notice 페이지의 `전체 보기`에서 스트리머별 그룹 순서가 아니라 전체 공지를 최신순으로 확인할 수 있게 한다.

### 변경 사항

- 전체 스트리머의 공지를 하나의 목록으로 펼치고 `date` 내림차순으로 정렬하는 순수 함수를 추가했다.
- `전체 보기` 탭은 정렬된 통합 공지 목록을 렌더링한다.
- 통합 목록에서는 각 카드에 스트리머 이름을 표시해 공지 출처를 유지한다.
- 공지 카드의 `.notice-flag` 앞에 스트리머 원형 아바타를 표시한다.
- 개별 스트리머 탭의 기존 그룹 UI와 공지 순서는 변경하지 않았다.

### 변경 파일

- `src/pages/NoticePage.tsx`
- `src/components/notice/NoticeCard.tsx`
- `src/components/notice/noticePresentation.ts`

### Verification

```bash
npm run build
```

- Result: PASS
- TypeScript project build: PASS
- Vite production build: PASS

```bash
git diff --check
```

- Result: PASS

- 인앱 브라우저 `/notice` 검증:
  - `전체 보기` 활성 상태와 통합 공지 grid 표시: PASS
  - 첫 20개 공지 날짜 내림차순(`06.18` → `06.17`): PASS
  - 통합 카드의 스트리머 이름 표시: PASS
  - 개별 스트리머 탭의 단일 그룹 렌더링: PASS
  - 브라우저 콘솔 오류 없음: PASS

### 미검증 항목

- Mock 데이터로 브라우저 동작을 검증했으며, 운영 백엔드 실데이터 연결 상태는 별도 통합 검증이 필요하다.

## v2.1.0 - 2026-06-19

### 목표

- 운영 legacy Members 화면(`꾸한성.site/members`)과 현재 React `/members`를 동일 viewport에서 비교한다.
- Tailwind 전환 과정에서 달라진 Members 전용 레이아웃과 카드·모달 표현을 legacy 디자인에 맞춘다.
- 현재 API 모델에 없는 정보를 임의로 만들지 않고, 제공되는 멤버 데이터 범위에서 시각적 구조를 복원한다.

### 변경 사항

- Members 페이지 전용 최대 폭을 legacy와 동일한 `1500px`, 좌우 여백을 `6%`로 복원했다.
- 고정 헤더 아래 페이지 시작 위치를 legacy의 전체 `140px` 간격과 맞췄다.
- Members 경로에서 과도한 vignette를 제거하고 legacy의 붉은 radial/grid 배경을 표시한다.
- 계급 제목의 불필요한 하단 구분선을 제거하고 Oswald 700 굵기를 적용했다.
- 카드 외부 컨테이너에 `320 × 420px` 크기 계약을 복원했다.
- 인물 이미지에 별도 portrait 영역과 멤버 색상 기반 하단 그라데이션을 추가했다.
- 카드 계급 라벨을 `MASTER`, `상현 N`, `LOWER N`, `NEW` 형식으로 표시한다.
- 카드 이름과 혈귀술 색상을 멤버 personal color에 연결했다.
- 카드에 키보드 Enter/Space 동작과 접근성 라벨을 추가했다.
- 상세 모달을 legacy의 최대 `850px` 양분 레이아웃으로 재구성했다.
- 모달에 큰 인물 이미지, 계급·이름·키워드·혈귀술·설명·TMI·SOOP CTA 구조를 복원했다.
- legacy에만 있고 현재 API 타입에는 없는 생일과 MBTI 배지는 추가하지 않았다.

### 변경 파일

- `src/pages/MembersPage.tsx`
- `src/components/members/MemberCard.tsx`
- `src/components/members/MemberModal.tsx`
- `src/components/members/memberPresentation.ts`
- `src/styles/global.css`

### Verification

```bash
npm run build
```

- Result: PASS
- TypeScript project build: PASS
- Tailwind/Vite production build: PASS

```bash
git diff --check
```

- Result: PASS

- Chrome desktop visual check:
  - 운영 legacy `꾸한성.site/members`: 확인
  - 로컬 `http://localhost:5173/members`: 확인
  - 페이지 상단 간격, 배경, 제목, 마스터 카드 비율: PASS
  - 카드 클릭과 legacy형 상세 모달 표시: PASS
  - 카드 계급 라벨 및 키보드 접근성 트리: PASS

### 미검증 항목

- 인앱 Browser 연결은 현재 세션에서 제공되지 않아 Browser 플러그인 대신 로컬 Chrome 화면으로 검증했다.
- 모바일 실기기 touch flip 동작은 별도 검증하지 않았다.
- 운영 API에 생일·MBTI 필드가 없으므로 legacy 모달의 해당 배지는 의도적으로 제외했다.

## v2.0.0 - 2026-06-19

### 목표

- 기존 전역 CSS를 Tailwind CSS 4.3 기반의 CSS-first 디자인 시스템으로 전환한다.
- 데스크톱 스타일을 축소하는 방식이 아니라 모바일 전용 내비게이션과 안전한 스크롤 구조를 제공한다.
- 정적 인라인 스타일은 Tailwind utility로 이동하고, 데이터 기반 색상·캘린더 배치처럼 런타임 값만 인라인에 남긴다.
- 기존 dark red/black castle 시각 언어와 live-card 상태 표현을 유지한다.

### Tailwind 구조

- `@tailwindcss/vite`를 Vite 플러그인으로 연결했다.
- `src/styles/tokens.css`의 `@theme`에서 color, font, breakpoint, container, spacing, radius, shadow token을 정의했다.
- `src/styles/global.css`에서 다음 Tailwind 확장 기능을 사용한다.
  - `@utility`: `page-shell`, `calendar-shell`, `glass-panel`, `no-scrollbar`, `focus-ring`
  - `@custom-variant`: `nav-active`, `can-hover`
  - `@variant`: 반응형 page padding과 hover-capable device 상태
  - `@apply`: 공통 card, button, page, modal, grid 패턴
  - `--alpha()`: theme color 투명도 조합
  - `--spacing()`: safe-area padding과 slider scroll padding 계산

### 반응형 변경

- 832px 미만에서는 데스크톱 내비게이션을 숨기고 2열 모바일 메뉴를 제공한다.
- Live, Schedule, History grid는 모바일 1열, 태블릿 2열, 데스크톱 3열로 전환한다.
- Members grid는 모바일 2열부터 시작해 화면 너비에 따라 최대 5열까지 확장한다.
- Weekly Calendar와 전체 Calendar는 7열 내용을 억지로 축소하지 않고 내부 수평 스크롤 컨테이너로 분리해 child clipping을 방지한다.
- modal, CTA, page padding은 safe area와 작은 화면 높이를 고려하도록 변경했다.
- `prefers-reduced-motion`에서는 반복 animation과 transition을 최소화한다.

### 접근성 및 상호작용

- 모바일 메뉴에 `aria-expanded`, `aria-controls`, route change 자동 닫기를 추가했다.
- 클릭 가능한 Live, Schedule, History, Times card에 keyboard focus와 Enter 동작을 추가했다.
- calendar modal에 dialog role, label, close button label을 추가했다.
- focus-visible 공통 ring utility를 적용했다.

### 의존성

- Added: `tailwindcss@4.3.1`, `@tailwindcss/vite@4.3.1`
- Removed: 소스에서 사용되지 않던 `swiper@11.2.10`
- `swiper` 제거 후 production dependency audit는 취약점 0건이다.

### Verification

```bash
npm run build
```

- Result: PASS
- TypeScript project build: PASS
- Tailwind/Vite production build: PASS

```bash
npm audit --omit=dev
```

- Result: PASS
- Production vulnerabilities: 0

```bash
npm audit
```

- Result: FAIL
- Remaining: Vite 5 개발 서버 경로의 `esbuild` advisory 2건 (moderate 1, high 1)
- 자동 수정은 Vite 8 major upgrade를 요구하므로 이번 Tailwind 리팩터링 범위에서는 강제 적용하지 않았다.

```bash
curl http://127.0.0.1:5173/<route>
```

- `/`: 200
- `/live`: 200
- `/members`: 200
- `/history`: 200
- `/times`: 200
- `/schedule`: 200
- `/calendar`: 200
- `/lika`: 200
- `/maintenance`: 200

### 미검증 항목

- 인앱 브라우저가 제공되지 않았고 로컬 앱 제어 권한도 없어 screenshot 기반 desktop/mobile visual regression은 수행하지 못했다.
- 백엔드 실데이터가 연결된 상태의 긴 제목, 많은 일정, 이미지 오류 상태는 별도 통합 검증이 필요하다.

## v1.0.0 - 2026-06-19

### 목표

- 페이지 파일에서 대형 JSX 블록과 내부 컴포넌트를 분리한다.
- 특정 페이지에서만 사용하는 컴포넌트는 `components/<page>/`에 모은다.
- 둘 이상의 페이지에서 반복되는 UI는 `components/common/`에서 관리한다.
- 전역 레이아웃은 페이지 컴포넌트와 분리한다.
- 기존 라우트, API hook, CSS class 계약과 사용자 동작은 유지한다.

### 새 컴포넌트 구조

```text
src/components/
├── calendar/
│   ├── CalendarControls.tsx
│   ├── CalendarModals.tsx
│   ├── CalendarViews.tsx
│   └── calendarUtils.ts
├── common/
│   ├── AsyncState.tsx
│   ├── PageHeader.tsx
│   └── ScheduleCard.tsx
├── history/
│   └── HistoryCard.tsx
├── home/
│   ├── CurrentMissionSection.tsx
│   ├── HomeHero.tsx
│   ├── IntroGate.tsx
│   ├── LiveStatusPanel.tsx
│   ├── MemberSlider.tsx
│   ├── NewsSection.tsx
│   ├── SchedulePreview.tsx
│   ├── WeeklyCalendar.tsx
│   └── YoutubeFeed.tsx
├── layout/
│   ├── SiteBackground.tsx
│   ├── SiteFooter.tsx
│   └── SiteHeader.tsx
├── lika/
│   ├── LikaCharacterInfo.tsx
│   ├── LikaDiary.tsx
│   ├── LikaGallery.tsx
│   └── LikaHero.tsx
├── live/
│   ├── LiveCard.tsx
│   ├── LiveGrid.tsx
│   └── LiveScheduleSection.tsx
├── members/
│   ├── MemberCard.tsx
│   ├── MemberModal.tsx
│   └── MemberRankSection.tsx
└── times/
    └── TimesItem.tsx
```

### 공용 컴포넌트

| 컴포넌트       | 사용 페이지                             | 역할                                    |
| -------------- | --------------------------------------- | --------------------------------------- |
| `PageHeader`   | Live, History, Times, Schedule          | 반복되는 페이지 제목과 설명 스타일 통합 |
| `LoadingState` | Members, Lika, History, Times, Schedule | spinner와 선택적 로딩 문구 통합         |
| `EmptyState`   | History, Times, Schedule                | 빈 데이터 안내 UI 통합                  |
| `ScheduleCard` | Live, Schedule                          | 멤버, 제목, 일정 시간, 설명 렌더링 통합 |

`ScheduleCard`는 페이지별 요구 차이를 props로 처리한다.

- Live: 최대 3명, 간단한 날짜, 읽기 전용
- Schedule: 최대 4명, 종료 시간·설명·외부 링크·CREW fallback 표시

### 페이지별 변경

#### Home

- 인트로 게이트, 히어로, 현재 방송, 일정 미리보기, 주간 캘린더, 뉴스, YouTube, 멤버 슬라이더를 각각 분리했다.
- `HomePage`는 API hook 호출, GSAP 초기화, 섹션 조합만 담당한다.

#### Calendar

- 날짜 변환, 일정 map 생성, 멤버 색상, 이벤트 배치 알고리즘을 `calendarUtils.ts`로 이동했다.
- 월간/주간 뷰, 이벤트/일자 모달, 헤더/필터 컨트롤을 분리했다.
- `CalendarPage`는 조회 상태와 선택 상태, 월/주 전환만 관리한다.
- 직접 사용하던 React Query 호출을 기존 `useCalendar` hook으로 통일했다.

#### Live

- 라이브 카드, 스켈레톤, 라이브 목록, 스케줄 섹션을 분리했다.
- 스케줄 카드는 `common/ScheduleCard`를 재사용한다.

#### Members

- 플립 카드, 상세 모달, 등급별 섹션을 분리했다.
- master/upper/lower/new 반복 JSX를 `MemberRankSection`으로 통합했다.

#### History / Times

- 반복 목록 항목을 `HistoryCard`, `TimesItem`으로 분리했다.
- 공용 페이지 헤더, 로딩, 빈 상태 컴포넌트를 사용한다.

#### Schedule

- 페이지 내부 스케줄 카드 구현을 제거하고 `common/ScheduleCard`를 사용한다.

#### Lika

- 히어로, 캐릭터 정보, 갤러리, 다이어리를 분리했다.
- 다이어리 공개 상태와 애니메이션 책임을 `LikaDiary` 내부로 이동했다.

#### Layout

- 배경, 헤더 내비게이션, 푸터를 각각 분리했다.
- `Layout`은 Lenis 수명주기, 라우트 변경 스크롤 초기화, Outlet 조합만 담당한다.

### 정리 결과

- 페이지 파일 총 라인 수: 1,609줄 → 406줄
- 기존 URL과 router 설정 변경 없음
- 기존 API client와 hook 시그니처 변경 없음
- 기존 전역 CSS class 이름 변경 없음
- 기존 레거시 삭제/마이그레이션 작업은 수정하지 않음

### 타입 보완

- `src/vite-env.d.ts`를 추가해 `import.meta.env`의 Vite 타입을 등록했다.
- 리팩토링 전 기준선 빌드에서 발생하던 `TS2339: Property 'env' does not exist on type 'ImportMeta'` 오류를 제거했다.

### Verification

```bash
npm run build
```

- Result: PASS
- TypeScript project build: PASS
- Vite production build: PASS

```bash
curl http://127.0.0.1:5173/<route>
```

- `/`: 200
- `/live`: 200
- `/members`: 200
- `/history`: 200
- `/times`: 200
- `/schedule`: 200
- `/calendar`: 200
- `/lika`: 200
- `/maintenance`: 200

```bash
python3 scripts/quick_validate.py
```

- Result: FAIL
- Reason: 저장소 루트에 기존 `.claude` 경로가 있어 `forbidden path exists: .claude`가 발생했다.
- Action: 이번 프론트엔드 리팩토링 범위 밖의 기존 사용자 경로이므로 삭제하거나 수정하지 않았다.

### 미검증 항목

- 현재 세션에서 인앱 브라우저를 사용할 수 없어 실제 화면의 시각적 회귀와 클릭 상호작용은 자동 검증하지 못했다.
- 백엔드 API가 연결된 상태의 실데이터 렌더링은 별도 통합 검증이 필요하다.

## 2026-07-29 — 팬아트 페이지 전용 배경

### 변경

- `/fanart` 경로에서만 `fanart-background-route` body class를 활성화한다.
- 16명 어린이 단체 이미지를 페이지 최상단에서 잘리지 않는 고정 배경으로 적용했다.
- 제목 위에 반응형 상단 여백을 두어 배경이 먼저 보이도록 했다.
- 갤러리 콘텐츠 가독성을 위해 아래로 갈수록 어두워지는 스크림을 함께 적용했다.
- 카드 정보는 마우스 hover·키보드 focus 시 이미지 위에 나타나며, 터치 환경에서는 항상 표시한다.

### 변경 파일

- `public/img/fanart-background-children-16.png`
- `src/components/Layout.tsx`
- `src/styles/global.css`

### Verification

- TypeScript project build: PASS
- Vite production build: PASS
- 생성된 CSS의 배경 이미지 경로와 `dist/img` 산출물 포함 여부: PASS
- 인앱 브라우저 연결 오류로 실제 화면 스크린샷 검증은 미완료

## 2026-07-30 — 관리자 팬아트 원본 미리보기

### 변경

- 관리자 승인 대기 목록의 썸네일을 클릭하면 기존 팬아트 라이트박스에서 원본 이미지를 표시한다.
- 닫기 버튼, 바깥 영역 클릭, `Escape` 키로 미리보기를 닫을 수 있다.
- 썸네일 버튼과 라이트박스에 키보드·스크린리더용 이름과 대화상자 속성을 추가했다.

### 변경 파일

- `src/pages/AdminFanArtPage.tsx`
- `src/components/fanart/FanArtLightbox.tsx`

### Verification

- TypeScript project build: PASS
- Vite production build: PASS
- 인앱 브라우저 연결 오류로 실제 클릭 상호작용은 미확인
