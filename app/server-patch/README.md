# 서버 변경: 공동 작업 공간 (도윤 님 확인 필요)

이 폴더의 화면(데모6)은 서버에 DB가 있으면 운영자 여러 명이 **같은 고객사 · 프로젝트를 함께** 보고 고칠 수 있다.
그러려면 서버(dev 브랜치 `eval-board/server`)에 아래 변경이 필요하다. 서버 코드는 도윤 님 담당이라 이 폴더에는 변경 파일(`공동작업공간.patch`)만 둔다.

## 바뀌는 것

| 파일 | 내용 |
| --- | --- |
| `app/main.py` | 환경변수 `SHARED_WORKSPACE=1`이면 모든 운영자가 같은 작업 공간(주인 `team`)을 읽고 쓴다. `/api/health`에 `shared`, `/api/workspace` 응답에 `shared`. 새 API `GET /api/workspace/version` (버전 · 마지막으로 저장한 운영자 · 시각) |
| `app/store.py` | `TEAM_OWNER = "team"` 운영자 줄을 만든다(비밀번호 해시 `!`라 로그인 불가). `workspace_meta.updated_by` 칸 추가, 저장할 때 운영자 이름을 남긴다. `workspace_version()` |
| `tests/test_shared_workspace.py` | 새 시험 4개: 두 운영자가 같은 작업 공간을 봄, 늦게 저장하면 409 후 최신 버전으로 다시 보내면 들어감, `team` 계정 로그인 불가, 끄면 운영자마다 따로 |
| `tests/test_store.py` | `/api/workspace` 응답에 `shared: false`가 더해진 것 반영 |

`SHARED_WORKSPACE`를 넣지 않으면 지금처럼 운영자마다 따로 저장한다. 운영자 계정 · 로그인은 그대로 따로다.

## 적용 · 확인

```bash
cd AX-9team            # dev 브랜치
git apply "Front_FNiedu_데모6(dev공유버전)/server-patch/공동작업공간.patch"
cd eval-board/server
TEST_DATABASE_URL=postgresql://... python -m pytest -q      # 2026-11-18 로컬 Postgres 16에서 173개 통과
# 서버 실행 시
SHARED_WORKSPACE=1 DATABASE_URL=postgresql://... uvicorn app.main:app
```

## 화면이 하는 일 (src/store/ProjectStoreProvider.tsx)

- 5초마다(창을 보고 있을 때만) `/api/workspace/version`을 묻고, 남이 저장했고 내게 안 보낸 변경이 없으면 최신 내용을 불러온다. 헤더에 "○○ 님이 고친 내용을 불러왔어요".
- 내가 저장하려는데 남이 먼저 저장했으면(409) 최신 내용을 불러와 그 위에 내 변경을 다시 얹어 보낸다(`lib/workspaceDiff.ts applyChanges`). 같은 칸을 둘 다 고쳤으면 나중에 저장한 쪽이 남는다.
- 지금 작업 중인 프로젝트는 운영자마다 따로(브라우저에 기억).
- 2026-11-18 운영자 두 명이 서로 다른 브라우저에서 확인: B가 A의 새 고객사를 6초 안에 봄, A가 마감일을 고치는 동안 B가 고객사를 등록해도 둘 다 남음.
