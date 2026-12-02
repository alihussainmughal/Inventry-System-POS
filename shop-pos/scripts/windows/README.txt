AUTO ZONE — STANDALONE WINDOWS PC EDITION
Windows 10 / 11, 64-bit (Intel or AMD). Not Windows 7 or ARM64.

START YOUR SHOP
1. Right-click AutoZone-POS-Windows-x64.zip and choose Extract All.
2. Move the extracted folder somewhere permanent, such as Documents\Shop POS.
3. Open Start Shop.cmd. Your default browser opens the shop.
4. On the first run, create your owner email and password (10+ characters).
5. Open Settings and enter your shop name, address, phone and stock preferences.

No npm install, Node installation, Java, Firebase project or internet is needed.
Node.js, SQLite and the built app are included. Use a current Edge, Chrome or
Firefox browser already installed on Windows. The app is not digitally signed.
Windows may show its normal downloaded-file security prompt.

The shop runs at http://127.0.0.1:3178 and is accessible only on this PC.
Start Shop also reopens an already running shop. Closing the browser does not
stop the shop. Use Stop Shop.cmd when finished. After restarting Windows,
open Start Shop.cmd again. A shortcut to Start Shop.cmd may be placed on Desktop.
Run it as your normal Windows user; administrator rights are not required.

UPDATING FROM MOTOR & CO.
Run Backup Shop and Stop Shop in the old folder first. Extract this Auto Zone
version into a new folder and run Start Shop under the same Windows account.
The existing MotorCoShopPOS data folder is retained so your records and login
continue working. Do not delete that folder after updating.

YOUR SAVED DATA
Data is separate from the app folder:
  %LOCALAPPDATA%\MotorCoShopPOS\data\shop.sqlite
Backups:
  %LOCALAPPDATA%\MotorCoShopPOS\backups
Logs:
  %LOCALAPPDATA%\MotorCoShopPOS\logs\shop.log
Open Data Folder.cmd opens this location. Each Windows user has a separate shop.
Keep using the same Windows account. Updating/replacing the app folder does not
erase this data. The release contains no demo sales, customer data or passwords.

Every completed transaction is saved immediately. SQLite uses a journal for
restart recovery; do not delete shop.sqlite-wal or shop.sqlite-shm while running.
The application folder can be on another disk, but use a local disk for data.
Do not run the database directly from a shared network folder or synced drive.

BACKUP AND RESTORE
Open Backup Shop.cmd to create a complete .sqlite backup, even while running.
Copy that backup to a USB drive or another disk to protect against PC failure.
The launcher also keeps the latest 31 automatic backups, created at startup,
daily while running, and at normal shutdown. Manual backups are kept until you
delete them. A same-disk backup does not protect against disk failure.

Restore Backup.cmd accepts a full .sqlite backup path. It validates the file,
asks you to type RESTORE, stops the app, backs up the current database, and
replaces it. Start Shop again and use the owner credentials from that backup.
Restoring an older backup replaces newer records; retain your current backup.
Complete database backups include the owner account: keep them private.
There is no email password-reset service in this offline edition. Keep your
owner sign-in details safe. Windows file access remains under your control.

MOVE EXISTING SHOP DATA FROM THE FIREBASE EDITION
On the existing shop, open Settings and export the full JSON backup.
Copy the JSON file to this Windows PC. Sign in, open Settings, choose import,
review the preview and apply it. This migrates shop records, not login accounts.
Check stock, customer balances and invoice numbering after the import.
For future moves between standalone PCs, use the complete .sqlite backup.
Copy backups, not a running database file. New sales on separate PCs do not sync.

TROUBLESHOOTING
If the browser did not open, visit http://127.0.0.1:3178 manually.
If it cannot connect, run Start Shop again and inspect logs\shop.log.
Check that the ZIP was fully extracted before opening Start Shop.
Do not move/delete the app folder while the shop is running; Stop Shop first.
If ports 3178 or 3179 are occupied by another app, stop that app or configure
SHOP_PORT in the Windows environment to an unused port (and the following port).
Logs contain startup/database error details; they do not contain your password.

PRINTING
Print receipts from the browser. Install your printer's Windows driver and
choose the appropriate paper size in the print dialog. A printer driver is
hardware-specific and is not part of this package.

PACKAGE CONTENTS
Start/Stop/Backup/Restore commands, local launcher, compiled application,
Windows x64 Node.js runtime, Windows image-processing runtime, license notices,
BUILD-INFO.json and SHA256SUMS.txt. No online service or updater is required.

Build verification: automated business/storage tests and production-browser
smoke tests run on Linux. Native Windows execution must be verified on the
target PC; this build machine does not provide a Windows session.
