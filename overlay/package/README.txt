냥터미널 (Nyang Terminal)

Windows Terminal의 분할 창마다 픽셀 고양이가 한 마리씩 살면서, 그 창에서 도는
Claude Code 세션의 상태를 소리 없는 몸짓으로 보여 줍니다.

소스와 문서: https://github.com/h102-log/cat


필요한 것
---------
- Windows 11 (Windows 10에서는 Microsoft Edge WebView2 런타임이 있어야 합니다)
- Windows Terminal
- Claude Code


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

4. 이미 떠 있던 Claude Code 세션은 다시 시작합니다. 그 뒤로 Windows Terminal에서
   claude를 실행하면 그 분할 창에 고양이가 삽니다.


쓰는 법
-------
- 작업 표시줄 오른쪽의 트레이 아이콘(숨겨진 아이콘 안에 있을 수 있습니다)에
  메뉴가 있습니다: Claude Code hook 설치, Claude Code hook 제거,
  로그인할 때 시작, 종료.
- "로그인할 때 시작"을 켜면 Windows에 로그인할 때 냥터미널이 저절로 뜹니다.
- 고양이를 마우스로 끌어 옮길 수 있습니다. 놓으면 그 자리 아래의 바닥으로
  떨어집니다.
- 고양이를 클릭하면 ♥가 뜹니다.
- 고양이를 우클릭하면 메뉴가 뜹니다: 고양이 추가, 상자 추가, 컵 추가,
  장난감 쥐 추가, 삭제, 전체삭제. 더한 것은 그 분할 창의 바닥에 놓이고
  끌어 옮길 수 있습니다. 세션의 고양이는 지울 수 없고, 전체삭제는 우클릭한
  분할 창의 것만 지웁니다. 더한 것은 냥터미널을 끝내면 사라집니다.
- 고양이 위의 우클릭은 터미널에 닿지 않습니다(붙여넣기는 고양이가 없는
  자리에서 합니다).


폴더를 옮겼을 때
----------------
트레이 메뉴에서 "Claude Code hook 설치"를 다시 고릅니다. "로그인할 때 시작"을
켜 두었다면 옮긴 뒤에는 꺼진 것으로 보이므로 다시 켭니다.


제거
----
1. 트레이 메뉴에서 "Claude Code hook 제거"를 고릅니다.
2. "로그인할 때 시작"이 켜져 있으면 끕니다.
3. "종료"를 고릅니다.
4. 이 nyang-terminal 폴더와 %LOCALAPPDATA%\nyang-terminal 폴더를 지웁니다.

냥터미널이 꺼져 있을 때는 이 폴더에서 명령 프롬프트를 열고
nyang-overlay.exe uninstall 로 hook을 지울 수 있습니다.
