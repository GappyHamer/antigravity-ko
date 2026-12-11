# antigravity-ko

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Platform: Windows](https://img.shields.io/badge/Platform-Windows-0078D6.svg)](#설치-방법)
[![Node.js >= 22.13](https://img.shields.io/badge/Node.js-%3E%3D22.13-339933.svg)](#설치-방법)

Google **Antigravity 2.0 데스크톱 앱** 및 **Antigravity IDE**를 위한 경량 Windows **한국어 UI 한글화** 도구입니다.

앱 설치 파일(`app.asar`)을 직접 변조하지 않는 **Zero-asar-patch** 방식으로 동작해, Antigravity가 자동 업데이트되어도 한글화가 유지되며 언제든 영어 원본으로 즉시 복원할 수 있습니다.

---

## 주요 특징

- **Zero-asar-patch**: Antigravity 설치 파일(`app.asar`)을 건드리지 않아 앱 자동 업데이트 후에도 깨지지 않습니다.
- **순수 텍스트 · 무의존성**: Node.js ESM + JSON으로만 작성되어 외부 `npm` 패키지, 바이너리, 텔레메트리, 런타임 외부 네트워크 호출이 없습니다.
- **3,003개 한국어 UI 사전 + 동적 패턴**: Agent 패널, Settings, Swarm 보드, Marketplace, 도구 실행 로그 등 Antigravity 2.0 고유 UI를 폭넓게 번역합니다.
- **코드 영역 안전 보호**: Monaco 코드 에디터, 터미널, 파일 트리, 코드 블록, 사용자 대화 메시지는 번역 대상에서 자동 제외됩니다.
- **실시간 언어 전환**: `Settings → Appearance`에 `한국어 (Korean)` / `English (원본)` 선택 메뉴가 추가되어 재시작 없이 즉시 전환됩니다.
- **Node.js 자동 준비**: 시스템에 Node.js `>= 22.13`이 없어도 `install.ps1`이 공식 Node.js 포터블 런타임을 SHA-256 검증 후 자체 `.runtime/` 폴더에 자동으로 구성합니다. (관리자 권한 불필요)

---

## 설치 방법

### 1. 원클릭 설치 (Windows PowerShell — 권장)

Windows PowerShell 창을 열고 아래 명령어를 붙여넣어 실행하세요.

```powershell
irm https://raw.githubusercontent.com/GappyHamer/antigravity-ko/main/install.ps1 | iex
```

> **처음 설치 시**: 이미 실행 중이던 Antigravity 창이 있다면 **한 번 완전히 종료했다가 다시 실행**하면 한국어 UI가 바로 적용됩니다.

#### 선택 옵션 (환경 변수로 지정)

```powershell
# AI 내부 사고·답변 언어까지 한국어 규칙(~/.gemini/config/rules/99_antigravity_ko_lang.md)으로 동기화
$env:AGY_SYNC_AI_LANG = '1'; irm https://raw.githubusercontent.com/GappyHamer/antigravity-ko/main/install.ps1 | iex

# Windows 시작프로그램 자동 등록 없이 설치
$env:AGY_NO_AUTOSTART = '1'; irm https://raw.githubusercontent.com/GappyHamer/antigravity-ko/main/install.ps1 | iex
```

### 2. 스크립트 확인 후 수동 설치 (보안 검토용)

원격 스크립트를 바로 실행하지 않고 내용을 확인한 뒤 설치하려면 아래처럼 진행하세요.

```powershell
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/GappyHamer/antigravity-ko/main/install.ps1" -OutFile "$env:TEMP\antigravity-ko-install.ps1"
notepad "$env:TEMP\antigravity-ko-install.ps1"
powershell -ExecutionPolicy Bypass -File "$env:TEMP\antigravity-ko-install.ps1"
```

### 3. Git 클론 후 로컬 적용 (Node.js >= 22.13 보유 시)

```powershell
git clone https://github.com/GappyHamer/antigravity-ko.git
cd antigravity-ko
powershell -ExecutionPolicy Bypass -File .\apply.ps1
```

---

## 관리 및 제거 방법

원클릭 설치(`install.ps1`)는 기본적으로 `$HOME\.antigravity-ko`에 설치됩니다.

### 설치 스크립트로 간편 관리

```powershell
# 현재 상태 확인 (데몬 PID, 연결 포트, 사전 항목 수)
& "$HOME\.antigravity-ko\install.ps1" -Status

# 일시 중지 (영어 UI 즉시 복원, 사전/설정은 유지)
& "$HOME\.antigravity-ko\install.ps1" -Stop

# 다시 시작
& "$HOME\.antigravity-ko\install.ps1" -Start

# 완전 제거 + 설치 폴더 삭제 + 바로가기/영어 원본 복원
& "$HOME\.antigravity-ko\install.ps1" -Uninstall -Purge
```

### CLI 직접 명령어

```powershell
cd "$HOME\.antigravity-ko"

node cli.mjs status       # 데몬 상태 및 연결 포트 확인
node cli.mjs lang ko      # 한국어 적용
node cli.mjs lang en      # 영어 원본 즉시 복원
node cli.mjs ai-lang on   # AI 한국어 응답 규칙 켜기 (off로 끄기)
node cli.mjs relaunch off # 콜드스타트 자동 재실행 끄기 (on으로 켜기)
node cli.mjs collect      # 현재 화면의 미번역 영어 UI 후보 수집
node cli.mjs check        # 코드/JSON 무결성 자체 점검
node cli.mjs uninstall    # 완전 제거 및 원본 복원
```

---

## 사용자 지정 번역 / 번역 제외 (`dict/custom.json`)

`dict/custom.json`을 수정하면 백그라운드 데몬이 변경을 감지해 실시간으로 반영합니다.

```json
{
  "Some English Phrase": "원하는 한국어 표현",
  "Keep English": null
}
```

- 문자열 값을 넣으면 해당 문구의 번역을 덮어씁니다.
- `null` 또는 `false`를 지정하면 해당 문구는 번역하지 않고 영어 원문을 유지합니다.

---

## 동작 원리 및 보안 안내

- **동작 원리**: 백그라운드 Node.js 경량 데몬(`src/daemon.mjs`)이 로컬 루프백(`127.0.0.1`) CDP(Chrome DevTools Protocol) WebSocket을 통해 Antigravity 창에 `src/injector.js`를 연결하여 UI 텍스트만 실시간으로 치환합니다.
- **바로가기 플래그**: 첫 실행 시 CDP 연결을 위해 바탕화면·시작메뉴·작업표시줄의 Antigravity 바로가기(`.lnk`)에 `--remote-debugging-port=0` 인수를 추가합니다. `uninstall` 실행 시 이 플래그와 시작프로그램(`Antigravity-ko.lnk`)을 모두 깨끗하게 원복합니다.
- **참고**: `--remote-debugging-port=0`은 로컬(`127.0.0.1`) 전용이지만, 보안 정책이 엄격한 사내 PC 등에서는 사용 여부를 사전에 확인하시기 바랍니다.

---

## 크레딧 및 라이선스

- 본 프로젝트는 [`CHANPAJN/antigravity-langpack`](https://github.com/CHANPAJN/antigravity-langpack) (MIT License)의 아키텍처와 한국어 사전을 기반으로 Windows 한국어 전용으로 경량화·재구성했습니다.
- [MIT License](LICENSE)로 배포됩니다.
