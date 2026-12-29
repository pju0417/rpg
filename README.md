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

- 이동 `WASD` · 조준 마우스 · 공격 좌클릭 · 회피 `Space` · 쓰러진 뒤 재시작 `R`

## 구조

- `src/sim/` 게임 규칙(이동, 전투, 몬스터 행동). 화면과 무관해서 나중에 서버로 옮길 수 있다.
- `src/render/` Three.js로 화면을 그리는 부분.
- `public/models/` 3D 모델. Kay Lousberg의 KayKit 시리즈(CC0)를 사용한다.
