냥터미널 (Nyang Terminal)

Windows Terminal의 분할 창마다 픽셀 고양이가 한 마리씩 살면서, 그 창에서 도는
Claude Code 세션의 상태를 소리 없는 몸짓으로 보여 줍니다.

소스와 문서: https://github.com/h102-log/cat


필요한 것
---------
미리 설치되어 있어야 하는 것:

- Windows 11 64비트(x64)
  Windows 10에서는 돌려 보지 않았습니다. Windows 10에서는 Microsoft Edge
  WebView2 런타임이 있어야 합니다(Windows 11에는 들어 있습니다).
- Windows Terminal
  고양이는 Windows Terminal 창에만 삽니다. 다른 터미널에서 띄운 세션에는
  고양이가 없습니다.
- Claude Code (네이티브 설치)
  세션 프로세스를 claude.exe라는 이름으로 찾습니다. 실행 파일 이름이
  claude.exe가 아닌 설치에서는 강제 종료 감지와, 오버레이를 다시 띄운 뒤
  떠 있던 세션과 다시 짝짓기가 되지 않습니다.

확인한 버전: Windows 11(빌드 26300), Windows Terminal 1.25.3131.0,
Claude Code 2.1.336–2.1.337. 더 낮은 버전은 확인하지 않았습니다.

필요 없는 것: Node.js, PowerShell, 관리자 권한, 따로 설치하는 런타임.
이 폴더의 nyang-overlay.exe와 WebView2Loader.dll 두 파일로 돕니다.


사양
----
개발 PC 한 대에서 잰 값입니다. 사양이 낮은 PC에서는 재지 않았습니다.

- CPU: 쉬는 동안은 코어 1개의 1% 미만입니다. 고양이를 끌거나 고양이가
  달리는 동안에는 코어 1개의 15–18%쯤 씁니다.
- 메모리: 웹뷰를 포함해 약 190MB를 씁니다.
- 디스크: 이 폴더와 데이터 폴더를 합쳐 50MB면 넉넉합니다.
- 화면 배율: 150% 이상을 권합니다. 100%에서는 고양이 칸이 48×48px로
  작게 보입니다(150%에서 96×96px).


설치
----
1. 이 nyang-terminal 폴더를 계속 둘 곳에 둡니다.
   예: %LOCALAPPDATA%\Programs\nyang-terminal
   설치한 hook에 이 폴더의 실행 파일 경로가 적힙니다. 나중에 폴더를 옮기면
   아래 "폴더를 옮겼을 때"를 따릅니다.

2. nyang-overlay.exe를 실행합니다.
   인터넷에서 받은 ZIP이면 Windows SmartScreen 경고가 뜰 수 있습니다(서명하지
   않은 실행 파일). '추가 정보'를 누른 뒤 '실행'을 누릅니다.

3. 처음 실행하면 Claude Code hook을 설치할지 묻습니다. '예'를 누르면
   Claude Code 사용자 설정(%USERPROFILE%\.claude\settings.json)에 냥터미널
   hook만 더합니다. 기존 hook은 그대로입니다. 고치기 전 설정은
   %LOCALAPPDATA%\nyang-terminal\settings.before-install.json에 남습니다.
   '아니오'를 골랐다면 나중에 트레이 메뉴의 "Claude Code hook 설치"로
   설치합니다.

4. hook을 설치하면 이어서 Windows에 로그인할 때 냥터미널을 자동으로
   시작할지 묻습니다. '예'를 누르면 PC를 켤 때마다 냥터미널이 함께 뜹니다.
   냥터미널이 꺼져 있는 동안에는 고양이가 없습니다. 나중에 트레이 메뉴의
   "로그인할 때 시작"으로 바꿀 수 있습니다.

5. 이미 떠 있던 Claude Code 세션은 다시 시작합니다. 그 뒤로 Windows Terminal에서
   claude를 실행하면 그 분할 창에 고양이가 삽니다.


설치가 바꾸는 곳
----------------
- %USERPROFILE%\.claude\settings.json: 냥터미널이 떠 있는 동안 냥터미널 hook을
  더하고, "종료"할 때와 Windows를 끌 때 뺍니다. 파일 전체를 2칸 들여쓰기로
  다시 씁니다(키 순서와 값은 그대로입니다).
- %LOCALAPPDATA%\nyang-terminal: 포트와 토큰, hook을 쓰기로 했는지와 질문에
  답했는지(install.json), 설치 전 설정의
  사본(settings.before-install.json), 마지막에 놓은 고양이 자리(home.json).
- "로그인할 때 시작"을 켜면 HKCU\Software\Microsoft\Windows\CurrentVersion\Run에
  값 nyang-terminal을 씁니다.


쓰는 법
-------
- 작업 표시줄 오른쪽의 트레이 아이콘(숨겨진 아이콘 안에 있을 수 있습니다)에
  메뉴가 있습니다: Claude Code hook 설치, Claude Code hook 제거,
  로그인할 때 시작, 종료.
- "로그인할 때 시작"을 켜면 Windows에 로그인할 때 냥터미널이 저절로 뜹니다.
- "종료"는 냥터미널 hook을 빼고 끝납니다. 냥터미널이 꺼져 있는 동안 hook이
  남아 있으면 Claude Code에 hook 오류가 뜨기 때문입니다. 다시 실행하면 hook을
  다시 넣습니다. Windows를 끌 때도 뺍니다.
- "Claude Code hook 제거"를 고르면 다음에 실행해도 hook을 넣지 않습니다.
  다시 쓰려면 "Claude Code hook 설치"를 고릅니다.
- 고양이를 마우스로 끌어 옮길 수 있습니다. 놓으면 그 자리 아래의 바닥으로
  떨어집니다.
- 고양이를 클릭하거나, 쉬는 고양이 위에 커서를 잠깐 올려 두면 ♥가 뜹니다.
- 쉬는 고양이는 방 안에서 움직이는 커서를 보고 따라오거나 앞발로 잡으려 합니다.
- 고양이를 우클릭하면 메뉴가 뜹니다: 고양이 추가, 상자 추가, 컵 추가,
  장난감 쥐 추가, 삭제, 전체삭제. 더한 것은 그 분할 창의 바닥에 놓이고
  끌어 옮길 수 있습니다. 세션의 고양이는 지울 수 없고, 전체삭제는 우클릭한
  분할 창의 것만 지웁니다. 더한 것은 냥터미널을 끝내면 사라집니다.
- (선택) 냥터미널 Claude Code 플러그인을 넣으면 쉬는 고양이가 입력줄 위의 글자
  줄을 밟고 올라가 눌러앉습니다. Claude Code 입력줄에서
  /plugin install nyang-terminal --marketplace h102-log/cat
  으로 넣고, /tui fullscreen 으로 전체 화면 레이아웃을 씁니다. 실제 Windows
  창에서는 아직 확인하지 않았습니다. 자세한 것은 소스의 plugin/README.md에
  있습니다.
- 고양이가 하는 일 전체는 위 "소스와 문서"의 README에 있습니다.


알아 둘 것
----------
- 고양이의 처음 자리(분할 창 아래 가운데)가 Claude Code 입력줄을 가릴 수
  있습니다. 끌어 옮기면 비킵니다.
- 고양이 위의 클릭은 마우스 단추를 뗄 때 터미널에 전달됩니다. 고양이 위에서
  시작한 텍스트 선택은 고양이 끌기가 됩니다.
- 고양이 위의 우클릭은 터미널에 닿지 않습니다(붙여넣기는 고양이가 없는
  자리에서 합니다).
- 고양이를 공중에 둘 수는 없습니다. 입력줄을 가리는 고양이는 옆으로 옮깁니다.
- hook을 설치하기 전에 시작한 세션에는 고양이가 없습니다. 다시 시작합니다.
- 냥터미널이 강제로 끝나면(작업 관리자 등) hook이 설정에 남아 Claude Code에
  hook 오류가 뜰 수 있습니다. 냥터미널을 다시 실행하거나, 아래 "제거"의
  uninstall 명령으로 뺍니다.
- 냥터미널을 다시 띄우면, 쉬고 있던 세션의 고양이는 그 세션에 다음 프롬프트를
  보낼 때 돌아옵니다. 그때 분할 창과 탭 제목에 nyang:<8자>가 잠깐 보입니다.


폴더를 옮겼을 때
----------------
옮긴 폴더의 nyang-overlay.exe를 실행하면 hook이 새 경로로 다시 들어갑니다.
"로그인할 때 시작"을 켜 두었다면 옮긴 뒤에는 꺼진 것으로 보이므로 트레이
메뉴에서 다시 켭니다.


제거
----
1. 트레이 메뉴에서 "Claude Code hook 제거"를 고릅니다.
2. "로그인할 때 시작"이 켜져 있으면 끕니다.
3. "종료"를 고릅니다.
4. 이 nyang-terminal 폴더와 %LOCALAPPDATA%\nyang-terminal 폴더를 지웁니다.
5. 플러그인을 넣었다면 Claude Code의 /plugin 메뉴에서 nyang-terminal을 지웁니다.


냥터미널이 꺼져 있을 때는 이 폴더에서 명령 프롬프트를 열고
nyang-overlay.exe uninstall 로 hook을 지울 수 있습니다.
