; What the Windows installer does besides electron-builder's own steps.

!macro customWelcomePage
  !insertmacro MUI_PAGE_WELCOME
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
    ; the entry that "Start with this computer" made, if it is for this copy
    ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.${PRODUCT_NAME}"
    ${if} $0 == '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
    ${orIf} $0 == "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.${PRODUCT_NAME}"
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "electron.app.${PRODUCT_NAME}"
    ${endIf}

    ; Saved items, history, reminders and AI settings stay unless the person says otherwise. No is the button already chosen.
    MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Also delete your saved items, history, reminders and AI settings?$\r$\n$\r$\nChoose No to keep them, for example if you will install ${PRODUCT_NAME} again. Deleting them cannot be undone." /SD IDNO IDNO keepData
      SetShellVarContext current
      RMDir /r "$APPDATA\${PRODUCT_NAME}"
      ${if} $installMode == "all"
        SetShellVarContext all
      ${endIf}
    keepData:
  ${endIf}
!macroend
