/** Modelos de vista del módulo Estudio bíblico. */

import type { StudyCategory, StudySectionType, StudyTopicStatus } from "./catalog.ts";
import type { StudyLinkInput } from "./validators.ts";

export type StudyLink = StudyLinkInput;

export type StudyTopicRecord = {
  id: string;
  title: string;
  category: StudyCategory;
  reference: string | null;
  notes: string | null;
  links: StudyLink[];
  createdBy: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type StudySessionSummary = {
  id: string;
  planWeekId: string;
  topicId: string;
  scheduledDate: string;
  scheduledTime: string | null;
  scheduledEndTime: string | null;
  completedAt: string | null;
  topicTitle: string;
  topicCategory: StudyCategory;
  topicReference: string | null;
  weekIndex: number;
  weekStart: string;
};

export type StudyPlanWeekView = {
  id: string;
  planId: string;
  weekIndex: number;
  weekStart: string;
  category: StudyCategory;
  isManual: boolean;
  session: StudySessionSummary | null;
  hasAvailableTopic: boolean;
};

export type StudyPlanView = {
  id: string;
  monthStart: string;
  weeks: StudyPlanWeekView[];
};

export type StudyTopicCard = {
  id: string;
  title: string;
  category: StudyCategory;
  reference: string | null;
  status: StudyTopicStatus;
  archivedAt: string | null;
  session: {
    id: string;
    scheduledDate: string;
    scheduledTime: string | null;
    scheduledEndTime: string | null;
    completedAt: string | null;
  } | null;
  linksCount: number;
  updatedAt: string;
};

export type StudyHistorySession = {
  id: string;
  topicId: string;
  topicTitle: string;
  topicCategory: StudyCategory;
  topicReference: string | null;
  scheduledDate: string;
  scheduledTime: string | null;
  scheduledEndTime: string | null;
  completedAt: string;
};

export type StudySectionView = {
  type: StudySectionType;
  position: number;
  label: string;
  body: string;
  links: StudyLink[];
  responsibleUserId: string | null;
  responsibleName: string | null;
};

export type StudySessionView = {
  id: string;
  planWeekId: string;
  topicId: string;
  scheduledDate: string;
  scheduledTime: string | null;
  scheduledEndTime: string | null;
  completedAt: string | null;
  weekIndex: number;
  weekStart: string;
  planCategory: StudyCategory;
  topic: StudyTopicRecord;
  sections: StudySectionView[];
  createdBy: string | null;
};

export type StudyPersonOption = {
  id: string;
  displayName: string;
};

export type StudyDashboard = {
  monthStart: string;
  plan: StudyPlanView | null;
  nextSession: StudySessionSummary | null;
  upcomingSessions: StudySessionSummary[];
  topics: StudyTopicCard[];
  historySessions: StudyHistorySession[];
  archivedTopics: StudyTopicCard[];
  canCreateTopics: boolean;
  isAdmin: boolean;
};
