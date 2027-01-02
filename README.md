# 협동 액션 RPG

친구들과 브라우저에서 함께 하는 로우폴리 3D 액션 RPG. 기획은 [docs/기획서.md](docs/기획서.md) 참고.

현재 1단계(혼자 하는 전투 시제품)까지 구현되어 있습니다.

## 실행

```bash
npm install
```

```bash
npm run dev
```

## 조작

- 이동: 마우스 우클릭(누르고 있으면 커서를 계속 따라감)
- 기본 공격: 마우스 좌클릭(커서 방향)
- 스킬: `Q` 방패 강타 · `W` 회전 베기 · `E` 돌진 · `R` 전장의 함성
- 회피: `Space`(커서 방향)
- 화질 변경 `G` · 쓰러진 뒤 재시작 `Enter`

스킬 수치는 `src/sim/config.ts`의 `SKILLS`에서 바꾼다.

## 구조

- `src/sim/` 게임 규칙(이동, 전투, 몬스터 행동). 화면과 무관해서 나중에 서버로 옮길 수 있다.
- `src/render/` Three.js로 화면을 그리는 부분.
- `public/models/` 3D 모델. Kay Lousberg의 KayKit 시리즈(CC0)를 사용한다.
