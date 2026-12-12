; Pasos propios del instalador por usuario (NSIS de Tauri).
; Abre el agente en segundo plano al iniciar sesión en Windows. La plantilla de Tauri borra este
; valor al desinstalar, pero no al actualizar.
!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${PRODUCTNAME}" '"$INSTDIR\${MAINBINARYNAME}.exe" --background'
!macroend
