export interface Badge {
  id: string;
  name: string;
  description: string;
  icon: string;
  condition: string;
}

export const badges: Badge[] = [
  {
    id: "first",
    name: "First Step",
    description: "Complete any 1 item",
    icon: "FIRST",
    condition: "complete_any_1",
  },
  {
    id: "ann_grad",
    name: "ANN Grad",
    description: "Complete all Day 1 videos",
    icon: "ANN",
    condition: "day_1_complete",
  },
  {
    id: "backprop",
    name: "Backprop Unlocked",
    description: "Complete Days 15, 16, 17",
    icon: "BP",
    condition: "backprop_complete",
  },
  {
    id: "halfway",
    name: "Halfway There",
    description: "Complete 42/84 videos",
    icon: "50",
    condition: "halfway_videos",
  },
  {
    id: "cnn_master",
    name: "CNN Master",
    description: "Complete all Day 5 videos",
    icon: "CNN",
    condition: "day_5_complete",
  },
  {
    id: "transformer",
    name: "Transformer",
    description: "Complete all Day 7 videos",
    icon: "TX",
    condition: "day_7_complete",
  },
  {
    id: "deep_learner",
    name: "Deep Learner",
    description: "Complete all 84 videos",
    icon: "DL",
    condition: "all_videos_complete",
  },
  {
    id: "subj_start",
    name: "Subject Starter",
    description: "Start any subject (complete 1 topic)",
    icon: "SUB",
    condition: "subject_start",
  },
  {
    id: "unit_done",
    name: "Unit Complete",
    description: "Complete any full unit in any subject",
    icon: "UNIT",
    condition: "unit_complete",
  },
  {
    id: "scholar",
    name: "Scholar",
    description: "Complete 50% of all subject topics",
    icon: "SCH",
    condition: "subjects_50_percent",
  },
  {
    id: "bachelor",
    name: "Bachelor",
    description: "Complete all topics in all 5 subjects",
    icon: "BACH",
    condition: "all_subjects_complete",
  },
  {
    id: "streak_3",
    name: "Streak 3",
    description: "Maintain a 3-day streak",
    icon: "S3",
    condition: "streak_3_days",
  },
  {
    id: "streak_7",
    name: "Streak 7",
    description: "Maintain a 7-day streak",
    icon: "S7",
    condition: "streak_7_days",
  },
  {
    id: "completionist",
    name: "Completionist",
    description: "Complete both deep learning + all subjects",
    icon: "ALL",
    condition: "all_complete",
  },
];
