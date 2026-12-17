# ScreenTime Tracker — Rehaan & Jahaan

A responsive, mobile-first web app to track, limit, and analyze daily screen time for **Rehaan (Age 13)** and **Jahaan (Age 11)** with **real-time cloud sync** across the kids' device and a parent's phone.

---

## Features at a Glance

- **Live Multi-Device Sync (Firebase Firestore):** Real-time `onSnapshot` listeners sync timer starts, pauses, stops, rule edits, and overrides immediately across devices.
- **Zero-Waste Timestamp Timer:** Stores UTC `sessionStartTime` and `accumulatedSecondsToday` in Firestore instead of writing every second, keeping usage well within Firebase's free Spark tier while staying accurate across refreshes.
- **Local Demo Mode:** Works immediately out of the box without API keys using `localStorage` (with cross-tab sync and sample 7-day history).
- **2× Double-Penalty Rollover Engine:** Watching past the daily limit automatically deducts `2×` the overwatch minutes from tomorrow's allowance (configurable between multi-day debt carry-over or clamping at `0` minutes).
- **Separate Child Accounts & Pages:** Rehaan and Jahaan each have their own isolated page/account (`?profile=rehaan` and `?profile=jahaan`) protected by their own 4-digit PIN (defaults: Rehaan `1111`, Jahaan `2222`), so neither child can start, pause, or stop the other's timer.
- **Study Time Tracker Module (Teal Tab):**
  - Open-ended count-up stopwatch (`00:00:00`) for both kids with **Start**, **Pause/Resume**, and **Stop & Log Time** controls synced via Firestore (`screentime/shared/study_sessions`).
  - Quick **Subject & Reflection Notes** modal on log so kids can record what they studied, distractions, and improvements.
  - **Daily, Weekly, Monthly & Yearly** study analytics with automatic **Potential Time Saved (at 2× speed / 50%)** calculations and reflection history.
- **PIN-Protected Parent Admin Mode (Default PIN: `1234`):**
  - Open **Parent Dashboard** (`?profile=parent`) to monitor both kids live, remotely **Pause** or **Force Stop** active timers, and manage all rules & PINs.
  - Set **Custom Day Overrides** for weekends, holidays, or special occasions (single day or date range).
  - Adjust global daily limits, penalty multiplier, overflow mode, change any PIN, or toggle whether child profiles require a PIN.
  - Add bonus/deduction minutes, **Forgive** overwatch penalties, and edit/delete/add session logs.
  - **Export / Import JSON** backups anytime.
- **Alerts & Analytics:**
  - Synthesized Web Audio chime at **5 minutes remaining** and distinct alarm + red pulsing state at **0:00 Overwatch**.
  - Live penalty preview during overwatch (`Overwatch: +6 mins | Tomorrow's penalty: -12 mins`).
  - Filterable KPI cards, Daily Usage vs. Limit bar chart, Rehaan vs. Jahaan trend area chart, and full session history table.

---

## Quick Start (Local Demo Mode)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the development server:
   ```bash
   npm run dev
   ```
3. Open the URL shown in your terminal (usually `http://localhost:5173`).
   - Without a `.env` file, the app runs in **Local Demo Mode** with sample 7-day history so you can test timers, charts, and Admin Mode (`PIN: 1234`) immediately.

---

## Step-by-Step: Enable Free Cloud Sync (Firebase Firestore)

Follow these steps to sync live between your kids' tablet/PC and your phone:

### Step 1: Create a Free Firebase Project
1. Go to the [Firebase Console](https://console.firebase.google.com/) and sign in with a Google account.
2. Click **Create a project** (or **Add project**), name it `screentime-tracker`, and click **Continue**.
3. You can disable Google Analytics for simplicity, then click **Create project**.

### Step 2: Create a Firestore Database
1. In the left sidebar of your Firebase project, click **Build → Firestore Database**.
2. Click **Create database**.
3. Choose a Cloud Firestore location close to you and click **Next**.
4. Select **Start in test mode** (for quick family setup) and click **Create**.
   - *Note on Security Rules:* Test mode allows read/write access for 30 days. For long-term private family use, update your **Firestore Rules** in the Firebase Console (`Firestore Database → Rules`) or keep the app URL private / add Firebase Auth if hosting publicly. Example rule allowing access to the `screentime` collection:
     ```js
     rules_version = '2';
     service cloud.firestore {
       match /databases/{database}/documents {
         match /screentime/{document=**} {
           allow read, write: if true;
         }
       }
     }
     ```

### Step 3: Register a Web App & Copy Your API Keys
1. In the Firebase Console, click the **gear icon** next to **Project Overview** → **Project settings**.
2. Scroll down to **Your apps** and click the **`</>` (Web)** icon.
3. Enter an app nickname (e.g., `screentime-web`) and click **Register app**.
4. Firebase will display a `firebaseConfig` object like this:
   ```js
   const firebaseConfig = {
     apiKey: "AIzaSy...",
     authDomain: "your-project.firebaseapp.com",
     projectId: "your-project",
     storageBucket: "your-project.firebasestorage.app",
     messagingSenderId: "1234567890",
     appId: "1:1234567890:web:abcdef"
   };
   ```

### Step 4: Paste Keys into `.env`
1. In the project root folder, copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Open `.env` and paste your values from `firebaseConfig`:
   ```env
   VITE_FIREBASE_API_KEY=AIzaSy...
   VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=your-project
   VITE_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
   VITE_FIREBASE_MESSAGING_SENDER_ID=1234567890
   VITE_FIREBASE_APP_ID=1:1234567890:web:abcdef
   ```
3. Restart `npm run dev` (or redeploy). The header badge will switch from **Local Demo** to **Live Cloud Sync**.

---

## Deploying to Your Phone & Kids' Devices (Optional)

You can host the app for free on **Vercel**, **Netlify**, or **Firebase Hosting**:
1. Run `npm run build` to verify the production bundle builds cleanly into `dist/`.
2. Add the same `VITE_FIREBASE_*` environment variables in your hosting provider's dashboard (Vercel/Netlify Environment Variables).
3. Open the deployed HTTPS URL on your phone and on the kids' device—and even choose **"Add to Home Screen"** on iOS/Android for an app-like experience!

---

## Commands

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite local dev server |
| `npm run build` | Type-check and build production bundle |
| `npm run preview` | Preview the production build locally |
| `npm test` | Run penalty & timer math unit tests |
