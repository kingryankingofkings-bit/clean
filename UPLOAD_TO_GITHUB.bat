@echo off
setlocal
cls
echo =====================================================
echo  Novel AI Composer - GitHub Upload Helper
echo =====================================================
echo.
echo This bypasses GitHub's website file-count upload problem.
echo Do NOT drag this folder into the GitHub website.
echo.
set /p REPO_URL=Paste your GitHub repository URL ending in .git then press Enter: 
if "%REPO_URL%"=="" (
  echo.
  echo No repo URL entered. Closing.
  pause
  exit /b 1
)

git --version >nul 2>&1
if errorlevel 1 (
  echo.
  echo Git is not installed or is not on your PATH.
  echo Install Git for Windows, then run this file again.
  echo https://git-scm.com/download/win
  pause
  exit /b 1
)

echo.
echo Preparing local Git repository...
if not exist .git (
  git init
)

git branch -M main

git remote remove origin >nul 2>&1
git remote add origin "%REPO_URL%"

echo.
echo Adding files...
git add .

echo.
echo Creating commit...
git commit -m "Initial app upload" || echo No new files to commit, continuing...

echo.
echo Uploading to GitHub...
git push -u origin main

if errorlevel 1 (
  echo.
  echo Upload failed. Most common reasons:
  echo 1. The GitHub repo was not empty. Create a new EMPTY repo with no README/license/gitignore.
  echo 2. GitHub needs you to sign in. Run: git push -u origin main
  echo 3. The repo URL was typed incorrectly.
  echo.
  pause
  exit /b 1
)

echo.
echo Done. Your app is now uploaded to GitHub.
pause
