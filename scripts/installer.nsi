; ============================================================================
; Script d'installation « Lecteur de carte » (Windows 10 / 11)
; Compilé avec makensis (binaire Linux fourni par electron-builder).
; L'application est embarquée depuis dist/win-unpacked.
; ============================================================================

Unicode true
SetCompressor /SOLID lzma
Name "Lecteur de carte"
OutFile "${PROJECT_DIR}/dist/Lecteur de carte Setup 1.0.0.exe"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\LecteurDeCarte"
Icon "${PROJECT_DIR}/icon.ico"

Section "Installation"
  SetOutPath $INSTDIR
  File /r "${PROJECT_DIR}/dist/win-unpacked/*"
  WriteUninstaller "$INSTDIR\uninstall.exe"

  CreateShortCut "$SMPROGRAMS\Lecteur de carte.lnk" "$INSTDIR\Lecteur de carte.exe"
  CreateShortCut "$DESKTOP\Lecteur de carte.lnk" "$INSTDIR\Lecteur de carte.exe"

  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Lecteur de carte" "DisplayName" "Lecteur de carte"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Lecteur de carte" "DisplayIcon" "$INSTDIR\Lecteur de carte.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Lecteur de carte" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Lecteur de carte" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Lecteur de carte" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
SectionEnd

Section "un.Desinstallation"
  StrCpy $R0 $EXEDIR
  ExecWait 'taskkill /IM "Lecteur de carte.exe" /F'
  Delete "$SMPROGRAMS\Lecteur de carte.lnk"
  Delete "$DESKTOP\Lecteur de carte.lnk"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Lecteur de carte"
  RMDir /r $R0
  Delete "$R0\uninstall.exe"
  RMDir $R0
SectionEnd
