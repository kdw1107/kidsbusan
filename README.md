# 키즈부산

부산에서 아이와 갈 곳을 지도와 목록으로 찾고 하루 코스를 짜는 웹페이지입니다. 설치나 빌드 없이 `index.html`을 브라우저로 열면 됩니다.

- `data/places.json`: 장소 정보. 모르는 값은 `null`로 두면 화면에 "확인 필요"로 나옵니다. `v`는 확인 수준입니다(A 공공 안내나 보도, B 소개 글, C 미확인). `approx`는 대략적인 좌표입니다.
- `tools/build_map.py`: 배경 지도와 도로 기준 이동 시간을 계산해 `data/map.js`를 만듭니다. 장소를 고치면 다시 실행하세요. `pip install pyarrow shapely scipy`가 필요합니다.
- `logic.js`: 운영일, 나이, 코스 계산. 검사는 `node logic.test.js`로 합니다.

들락날락 정보: 부산광역시 공공데이터(data.go.kr 15143547, 2026-08-12 기준). 원본은 위도와 경도 열이 서로 바뀌어 있어 바로잡았습니다.
지도 데이터: © OpenStreetMap 기여자(ODbL), Overture Maps Foundation. 지도 라이브러리: Leaflet(BSD-2).
