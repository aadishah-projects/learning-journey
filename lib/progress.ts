import {
  earnBadge,
  getDLProgress,
  updateStreak,
} from "./storage";
import { deepLearningVideos } from "./data/deep-learning";

export function calculateDLProgress(): {
  completed: number;
  total: number;
  percentage: number;
} {
  const progress = getDLProgress();
  const completed = progress.flat().filter((v) => v).length;
  const total = deepLearningVideos.length;
  return { completed, total, percentage: Math.round((completed / total) * 100) };
}

export function getHoursWatched(speed: number = 1): number {
  void speed;
  const progress = getDLProgress();
  let minutes = 0;

  deepLearningVideos.forEach((video, index) => {
    // Find which day and which position
    let videoIndex = index;
    let dayIndex = 0;
    let offset = 0;

    for (let d = 0; d < 7; d++) {
      const dayVideoCount = progress[d].length;
      if (videoIndex < offset + dayVideoCount) {
        dayIndex = d;
        videoIndex = videoIndex - offset;
        break;
      }
      offset += dayVideoCount;
    }

    if (progress[dayIndex] && progress[dayIndex][videoIndex]) {
      minutes += video.duration;
    }
  });

  return Math.round(minutes / 60);
}

export function getRemainingHours(speed: number = 1): number {
  const totalMinutes = deepLearningVideos.reduce((sum, v) => sum + v.duration, 0);
  const progress = getDLProgress();
  let watchedMinutes = 0;

  deepLearningVideos.forEach((video) => {
    const dayVideos = deepLearningVideos.filter((item) => item.day === video.day);
    const indexInDay = dayVideos.findIndex((item) => item.id === video.id);
    if (progress[video.day - 1]?.[indexInDay]) {
      watchedMinutes += video.duration;
    }
  });

  const remaining = (totalMinutes - watchedMinutes) / 60 / speed;
  return Math.max(0, Math.round(remaining));
}

export function getCompletedDays(): number {
  const progress = getDLProgress();
  return progress.filter((dayVideos) => dayVideos.every((v) => v)).length;
}

export function checkAndAwardBadges(): string[] {
  const awardedBadges: string[] = [];
  const dlProgress = calculateDLProgress();
  const progress = getDLProgress();

  // First step
  if (dlProgress.completed > 0) {
    if (earnBadge("first")) {
      awardedBadges.push("first");
    }
  }

  // ANN grad - Day 1 complete
  if (progress[0] && progress[0].every((v) => v)) {
    if (earnBadge("ann_grad")) {
      awardedBadges.push("ann_grad");
    }
  }

  // Backprop - Days 15, 16, 17
  const backpropVideos = [14, 15, 16]; // indices in day 2 (days 15-17)
  if (
    backpropVideos.every((idx) => {
      const videoId = idx + 1; // Convert to 1-based
      for (let day = 0; day < 7; day++) {
        const dayStart = deepLearningVideos.filter((v) => v.day === day + 1)[0]
          ?.id;
        if (dayStart && dayStart <= videoId) {
          const indexInDay = videoId - dayStart;
          if (progress[day] && progress[day][indexInDay]) {
            return true;
          }
        }
      }
      return false;
    })
  ) {
    if (earnBadge("backprop")) {
      awardedBadges.push("backprop");
    }
  }

  // Halfway
  if (dlProgress.completed >= 42) {
    if (earnBadge("halfway")) {
      awardedBadges.push("halfway");
    }
  }

  // CNN master - Day 5 complete
  if (progress[4] && progress[4].every((v) => v)) {
    if (earnBadge("cnn_master")) {
      awardedBadges.push("cnn_master");
    }
  }

  // Transformer - Day 7 complete
  if (progress[6] && progress[6].every((v) => v)) {
    if (earnBadge("transformer")) {
      awardedBadges.push("transformer");
    }
  }

  // Deep learner - All 84 videos
  if (dlProgress.completed === 84) {
    if (earnBadge("deep_learner")) {
      awardedBadges.push("deep_learner");
    }
  }

  // Streak badges
  const getStreakData = async () => {
    try {
      const storage = await import("./storage");
      const streakData = storage.getStreakData();

      if (streakData.current >= 3) {
        if (earnBadge("streak_3")) {
          awardedBadges.push("streak_3");
        }
      }

      if (streakData.current >= 7) {
        if (earnBadge("streak_7")) {
          awardedBadges.push("streak_7");
        }
      }
    } catch {
      // Ignore if storage not available
    }
  };

  getStreakData();

  // Update streak
  try {
    updateStreak();
  } catch {
    // Ignore if storage not available
  }

  return awardedBadges;
}
