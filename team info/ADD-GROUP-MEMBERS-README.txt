ADD GROUP MEMBERS - HOW TO USE
==============================

Group: woxhack_26@woxsen.edu.in
List:  group_members_woxsen_279.txt  (279 school addresses, duplicates removed)
This script does NOT include the 8 gmail.com addresses.

FILES
-----
Add-GroupMembers.ps1       The script.
group_members_woxsen_279.txt   The list, one address per line.
test_5_semi.txt            A 5-address test for Outlook web bulk paste.


BEFORE YOU START
----------------
You need the ExchangeOnlineManagement PowerShell module. If it is not installed,
run this once in Windows PowerShell:

    Install-Module ExchangeOnlineManagement -Scope CurrentUser

Your school may block module installations or PowerShell scripts. If it does,
do not try to bypass the restriction. Use the Outlook web method at the bottom
or ask IT to run the script for you.


DRY RUN FIRST (safe, changes nothing)
------------------------------------
Open Windows PowerShell and run:

    cd $HOME\Downloads
    .\Add-GroupMembers.ps1 -Group "woxhack_26@woxsen.edu.in" -Path ".\group_members_woxsen_279.txt" -WhatIf

What you should see:
- "Read 279 unique valid address(es)"
- "Already members: ..." (could be 0 or a few)
- "To add: ..." (should be 279 or slightly fewer)
- It processes batches but does not change anything.

Check that the numbers look right. If the file is wrong or the group is wrong,
stop here.


REAL RUN
--------
Run the same command without -WhatIf:

    cd $HOME\Downloads
    .\Add-GroupMembers.ps1 -Group "woxhack_26@woxsen.edu.in" -Path ".\group_members_woxsen_279.txt"

A sign-in window will open. Use your school account and complete MFA.

What it does:
- Skips addresses that are already members.
- Adds the rest in batches of 50.
- If a batch fails, it retries address by address so one bad address does not
  stop the whole batch.
- Writes a log file named group-add-log-YYYYMMDD-HHMMSS.csv in Downloads.

Open the log and check the Success column. If everything is Success, you are done.
If some fail, fix those addresses and run the same command again; it is safe
because already-added addresses are skipped.


IF IT SAYS ACCESS DENIED / NOT AUTHORIZED
----------------------------------------
Your account may not have Exchange permission to change group membership, even
though you are the group owner in Outlook. Do not keep retrying. Use the web
method below or ask IT to run the script.


OUTLOOK WEB FALLBACK / BULK PASTE TEST
--------------------------------------
The new Outlook and Outlook on the web usually add group members one at a time.
Some versions accept a pasted list, so test with 5 first:

1. Open Outlook web.
2. Go to Groups > woxhack_26@woxsen.edu.in.
3. Click the member count / Add members.
4. Paste the contents of test_5_semi.txt into the Add members box.
5. See whether all 5 are added.

If all 5 are added, the web UI accepts pasted lists. Then use batches of about
50 from the group_members_batch files. If only one is added, the web UI cannot
bulk-add; use the script if your school allows it, or ask IT.


THE 8 GMAIL ADDRESSES
---------------------
They are in group_members_external_8.txt and were intentionally left out.
Adding them may create guest invitations and may be blocked or require approval.
Only add them if you are sure those people should receive group mail.
