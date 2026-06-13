# 💖 Your Love Story - Instagram Scheduler Dashboard

A premium, cosmos-themed visual novel scheduling dashboard designed to manage, queue, and automate Instagram promotional posts for **Your Love Story** using React/Next.js, Groq Vision API, Vercel Blob, and Vercel KV.

![Cosmos Theme](https://img.shields.io/badge/theme-cosmos--dark-8c52ff?style=for-the-badge)
![Framework](https://img.shields.io/badge/Next.js-14.2-black?style=for-the-badge&logo=next.js)
![API](https://img.shields.io/badge/Groq--Llama%203.2-Vision-ff4b7d?style=for-the-badge)

---

## ✨ Features

- **Interactive Manual Uploads**: Drag and drop screenshot captures of your visual novel.
- **Groq Vision Auto-Captioning**: Integrates `meta-llama/llama-4-scout-17b-16e-instruct` to inspect screenshots and write story hooks, choices, captions, and hashtags automatically.
- **Auto-Slot Queue Allocation**: Automatically assigns posts to the next available daily time slots (**9:00 AM, 12:00 PM, and 9:00 PM IST**) serial-wise.
- **Direct Instagram Publishing**: Handles Meta Graph API container creation, processing status polling, and publishing automatically.
- **Dual Fallback Design**:
  - **Local Dev Mode**: Saves files inside `public/uploads/` and stores data in a local SQLite `posts.db` file.
  - **Cloud Production Mode**: Automatically switches to **Vercel Blob** for direct public image hosting and **Vercel KV** (Redis) for database storage.

---

## 🛠️ Local Development Setup

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Run the Development Server**:
   ```bash
   npm run dev
   ```

3. **Configure API Keys**:
   - Open your browser to [http://localhost:3000](http://localhost:3000).
   - Click the **Settings** gear icon in the top right.
   - Input your **Groq API Key**, **Instagram Business Account ID**, and **Facebook Page Access Token**.
   - These are saved securely in your local database.

---

## 🚀 Cloud Deployment (Vercel)

1. Push this repository to your GitHub account.
2. Link the repository on the **Vercel Dashboard**.
3. Under the **Storage** tab of your project on Vercel:
   - Click **Connect Database** -> Select **KV** (Redis) and connect it.
   - Click **Connect Database** -> Select **Blob** (Storage) and connect it.
4. Under the **Settings -> Environment Variables** tab on Vercel, add:
   - `GROQ_API_KEY`: Your Groq API Key.
   - `INSTAGRAM_BUSINESS_ACCOUNT_ID`: Your Instagram Business Account ID.
   - `FACEBOOK_PAGE_ACCESS_TOKEN`: Your Facebook Page Access Token.
   - `CRON_SECRET`: A secure random string to protect your publish endpoint.
5. Deploy the project!

---

## 📅 Scheduling (Bypassing Vercel Hobby limits)

Vercel Hobby (free) accounts limit Cron Jobs to run **once per day**. Because the scheduler is designed to post **3 times a day** (9 AM, 12 PM, 9 PM IST), you can easily bypass this limitation using one of the following methods:

### Method A: Use a Free External Scheduler (Recommended)
1. Go to [cron-job.org](https://cron-job.org/) (a 100% free cron trigger service).
2. Create a new cron job pointing to your Vercel deployment's publish endpoint:
   `https://yourlovestory-instagram-scheduler.vercel.app/api/cron/publish`
3. Schedule it to run at **12:00 PM** and **9:00 PM IST** (Vercel Cron already covers the **9:00 AM IST** slot automatically).

### Method B: Update Local Windows Task Scheduler
If you want to use your local computer to trigger the posts:
1. Open PowerShell as Administrator.
2. Run the updated `schedule_task.ps1` script:
   ```powershell
   ./schedule_task.ps1
   ```
This script will configure Windows Task Scheduler to wake up at 9 AM, 12 PM, and 9 PM daily, execute a quick web request to your Vercel URL, and immediately sleep (utilizing 0% idle resources on your computer).
