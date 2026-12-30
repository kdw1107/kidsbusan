# 키즈부산

부산에서 아이와 갈 곳을 지도와 목록으로 찾고 하루 코스를 짜는 웹페이지입니다. 설치나 빌드 없이 `index.html`을 브라우저로 열면 됩니다.

- `data/places.json`: 장소 정보. 모르는 값은 `null`로 두면 화면에 "확인 필요"로 나옵니다. `v`는 확인 수준입니다(A 공공 안내나 보도, B 소개 글, C 미확인). `approx`는 대략적인 좌표입니다.
- `tools/build_map.py`: 배경 지도와 도로 기준 이동 시간을 계산해 `data/map.js`를 만듭니다. 장소를 고치면 다시 실행하세요. `pip install pyarrow shapely scipy`가 필요합니다.
- `maps.js`: 지도를 그리는 부분. 네이버 지도와 내장 지도(Leaflet)가 있고, 네이버를 쓸 수 없으면 내장 지도가 뜹니다.
- `logic.js`: 운영일, 나이, 코스 계산. 검사는 `node logic.test.js`로 합니다.

## 네이버 지도와 GitHub Pages

1. 저장소 Settings > Pages에서 Source를 Deploy from a branch로 두고, 브랜치와 `/ (root)`를 고릅니다.
2. 네이버 클라우드 콘솔의 Maps에서 Application을 등록합니다. Dynamic Map을 고르고 Web 서비스 URL에 `https://<계정>.github.io`를 넣습니다. 경로는 뺍니다.
3. `index.html`의 `NAVER_ID`에 Client ID를 넣습니다. Client Secret은 저장소에 넣지 않습니다.

네이버 지도는 `github.io` 주소와 `localhost`에서만 켜집니다. 자체 도메인을 쓰면 `HOSTED`도 고쳐야 합니다.

## 휴대폰 앱

`manifest.webmanifest`와 `sw.js`로 홈 화면에 설치할 수 있고 인터넷 없이도 열립니다. 화면에 꼭 필요한 파일을 새로 만들면 `sw.js`의 `FILES`에도 넣으세요.

## 로그인 (Firebase)

`account.js`가 로그인, 저장한 코스, 비밀번호 초기화 승인을 맡습니다. `index.html`의 `FIREBASE`가 비어 있으면 로그인 버튼이 나오지 않습니다.

1. Firebase 콘솔에서 프로젝트를 만듭니다. 무료 Spark 요금제로 충분합니다.
2. Authentication에서 이메일/비밀번호 로그인을 켜고, 승인된 도메인에 `<계정>.github.io`를 넣습니다. 비밀번호 정책은 8자 이상으로 둡니다.
3. Firestore Database를 프로덕션 모드로 만들고 `firestore.rules` 내용을 규칙 탭에 붙여 게시합니다.
4. 웹 앱을 등록하고 `apiKey`, `authDomain`, `projectId`를 `FIREBASE`에 넣습니다. 서비스 계정 키는 저장소에 넣지 않습니다.
5. 관리자는 사이트에서 가입한 뒤, 콘솔에서 `admins` 컬렉션에 본인 사용자 UID를 문서 ID로 하는 문서를 만듭니다.

`firestore.rules`를 고치면 콘솔에도 다시 게시해야 합니다.

`places.json`의 휴무 규칙: `off: ["월2"]`는 둘째 월요일, `after: "*"`는 공휴일 다음날, `after: "월"`은 공휴일인 월요일의 연휴 다음날입니다.

들락날락 정보: 부산광역시 공공데이터(data.go.kr 15143547, 2026-08-12 기준). 원본은 위도와 경도 열이 서로 바뀌어 있어 바로잡았습니다.
지도 데이터: © OpenStreetMap 기여자(ODbL), Overture Maps Foundation. 지도 라이브러리: Leaflet(BSD-2).
