# Kin

**One shared memory for the people who care for someone together.**

Kin is a web app for families who share care. Instead of asking "What did the doctor say?" or "Who already called the clinic?", you ask Kin. It remembers what your family has told it and answers from your own records, with the sources shown.

> Kin is a prototype. Please use **synthetic (made-up) information only**. Kin supports caregivers and does not replace medical advice. For health decisions, always consult a doctor or other clinician. In an emergency, call your local emergency number.

---

## What Kin does

- **Remembers your care story.** Chats are saved, so past conversations can be found again.
- **Shares it with the family.** An update from one person is available to every relative in the family space.
- **Answers from your own history.** Ask a question and Kin responds using what your family has recorded, not generic web advice.
- **Shows its sources.** Every answer can show the saved updates behind it.
- **Asks before it saves.** Kin never stores an update as a confirmed fact until you choose **Save update**.

## Why it's useful

Care is often split across siblings, partners and friends. Details end up scattered across text threads and memory. Kin keeps them in one place, so the person who answers the phone at 9 pm has the same picture as the person who went to the last appointment.

## How to use Kin

1. **Create an account** and start a **family space**.
2. **Invite a relative.** Open **Family members**, create a one-time invite code and share it with them. Each code works once.
3. **Share an update.** Type a note, such as "Mom felt dizzy after the new tablet," and press **Send**. Choose **Save update** when Kin asks.
4. **Ask a question.** A relative can ask about it later from their own account, such as "Has Mom had any reactions to the new tablet?"
5. **Check the sources.** Select **View sources** to see the saved update behind the answer. **Search details** shows the technical record and relevance scores.

## Screenshots

<table>
  <tr>
    <td width="50%" align="center">
      <img src="https://github.com/user-attachments/assets/f495c90b-2bb0-411a-b6c2-2cd3f7902643" alt="Screenshot 1" width="100%"><br>
      <sub>Caption 1</sub>
    </td>
    <td width="50%" align="center">
      <img src="https://github.com/user-attachments/assets/3cc4aa14-04ea-41c2-8b52-84e3f9717c5d" alt="Screenshot 2" width="100%"><br>
      <sub>Caption 2</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="https://github.com/user-attachments/assets/b3d173eb-e727-4203-9544-e924b15a0a2f" alt="Screenshot 3" width="100%"><br>
      <sub>Caption 3</sub>
    </td>
    <td width="50%" align="center">
      <img src="https://github.com/user-attachments/assets/0b04059b-509d-4498-a2c7-c845a442bca3" alt="Screenshot 4" width="100%"><br>
      <sub>Caption 4</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="https://github.com/user-attachments/assets/da6f1d30-f8f6-45a7-8808-445d5da597f5" alt="Screenshot 5" width="100%"><br>
      <sub>Caption 5</sub>
    </td>
    <td width="50%" align="center">
      <img src="https://github.com/user-attachments/assets/89cf0990-cbcf-4855-9cac-6211f05754a8" alt="Screenshot 6" width="100%"><br>
      <sub>Caption 6</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="https://github.com/user-attachments/assets/0afb1ed4-b74a-4a91-9635-ebecfa97d3c7" alt="Screenshot 7" width="100%"><br>
      <sub>Caption 7</sub>
    </td>
    <td width="50%"></td>
  </tr>
</table>

## Your privacy

- Each family has its own separate, shared space.
- Only members who joined with an invite code can see it.
- Please enter synthetic information only while Kin is a prototype.
- The Terms and Privacy pages are drafts and are still being reviewed.

## What works today, and what's coming

| Available now | Coming next |
| --- | --- |
| Accounts and family spaces | Email verification and account recovery |
| One-time invite codes | Private notes for each member |
| Saved conversations | Document upload (discharge summaries, prescriptions) |
| Confirmed updates | Conflict detection when two people log different facts |
| Answers with sources | Versioned weekly digests |
| | Structured schedules for medications and appointments |
| | Published benchmark results |

## Powered by Meko

Kin runs on the [Meko](https://mekodata.ai/) context engine (built on YugabyteDB). Meko stores your family's conversations and confirmed updates and retrieves the right pieces when you ask a question. Kin was built for the ContextCon "Remember Everything" hackathon.
