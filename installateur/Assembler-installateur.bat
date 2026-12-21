@echo off
rem Assemblage de l'installateur Lecteur de carte a partir des deux fichiers .part
rem A placer dans le meme dossier que les fichiers .part1 et .part2

echo Assemblage de l'installateur Lecteur de carte...
copy /b "Lecteur de carte Setup 1.0.0.part1"+"Lecteur de carte Setup 1.0.0.part2" "Lecteur de carte Setup 1.0.0.exe" >nul

if exist "Lecteur de carte Setup 1.0.0.exe" (
  echo.
  echo Installateur recree : Lecteur de carte Setup 1.0.0.exe
  echo Double-cliquez sur ce fichier pour lancer l'installation.
) else (
  echo.
  echo ERREUR : les fichiers parties sont introuvables.
  echo Verifiez que les deux fichiers .part sont dans ce meme dossier.
)

pause
