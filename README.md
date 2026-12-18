# Learning Journey Website

A personal learning progress tracker for your **Deep Learning** (100 Days of Deep Learning from CampusX) and **Academic Subjects** (Engineering Economics, AI, Software Engineering, Simulation & Modelling, Algorithms).

## Features

### 📊 Dashboard
- Overall progress tracking (Deep Learning + Subjects combined)
- Weekly learning plan visualization
- Subject cards with progress bars
- Recent activity feed
- Statistics: videos watched, hours studied, days completed, streaks

### 🎬 Deep Learning Tracker
- All 84 videos from the CampusX course organized by 7 days
- Collapsible day cards with video lists
- Mark videos complete with satisfying animations
- Track hours watched with playback speed adjustment (1x, 1.25x, 1.5x)
- Study tips for each day
- Real-time progress updates

### 📚 Academic Subjects
- 5 subjects with customizable topic lists
- Unit-based organization with progress bars
- Checkbox system for tracking topics
- Study notes per subject
- Edit topics in JSON format
- Subject-specific progress stats

### 🎯 Gamification
- XP-style progress bars
- Streak counter (consecutive days of learning)
- 14 badges to unlock
- Toast notifications on completions
- Activity log of recent accomplishments

### 💾 Data Management
- All progress stored in browser (localStorage)
- No account needed, no login required
- Export/Import feature for backups
- Automatic progress saving
- Works offline after first load

## Tech Stack

- **Framework**: Next.js 14+ with App Router
- **Styling**: Tailwind CSS
- **Icons**: Lucide React
- **Storage**: Browser localStorage (100% client-side)
- **Deployment**: Static export (no server needed)

## Getting Started

### Prerequisites
- Node.js 18+
- npm or yarn

### Installation

```bash
cd learning-journey-website
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## Building for Production

```bash
npm run build
# Output in 'out/' directory
```

## Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed hosting instructions.

**Quick Deploy to Vercel**:
```bash
npm i -g vercel
vercel
```

## Customization

### Change Your Name
Settings (⚙️) → Update "Your Name"

### Edit Subject Topics
Subject page → "✏️ Edit Topics" → Paste JSON:
```json
[
  {
    "unit": "Unit 1",
    "topics": ["Topic 1", "Topic 2"]
  }
]
```

## Features

- ✅ All data stored locally (no backend required)
- ✅ No login needed
- ✅ Export/Import backups
- ✅ Mobile responsive
- ✅ Works offline
- ✅ Dark and light themes

## Project Structure

```
app/
  ├── page.tsx              # Dashboard
  ├── deep-learning/        # Video tracker
  ├── checklist/            # Study list
  ├── tutorial-playlists/   # Imported playlists
  └── about/                # About page

lib/
  ├── storage.ts            # localStorage utilities
  ├── progress.ts           # Calculations
  └── data/                 # Course data
```

## Troubleshooting

**Progress not saving?**
- Check localStorage is enabled
- Try incognito mode
- Check browser console

**Site not updating after deployment?**
- Hard refresh (Ctrl+Shift+R)
- Clear browser cache
- Check CDN cache

---

Built with Next.js, Tailwind CSS, and ❤️
