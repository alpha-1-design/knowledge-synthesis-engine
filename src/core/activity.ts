/**
 * Shared in-memory activity feed.
 * Both the API routes and background jobs (Scout) push events here;
 * the frontend polls /api/v1/activity to render the live feed.
 */

export type ActivityType = 'info' | 'warn' | 'ai';

export interface ActivityEntry {
  id: number;
  msg: string;
  type: ActivityType;
  timestamp: string;
}

const MAX_ENTRIES = 100;
const activityBuffer: ActivityEntry[] = [];

export function addActivity(msg: string, type: ActivityType = 'info'): void {
  activityBuffer.unshift({
    id: Date.now() + Math.floor(Math.random() * 1000), // avoid id collisions within the same ms
    msg,
    type,
    timestamp: new Date().toISOString(),
  });
  if (activityBuffer.length > MAX_ENTRIES) activityBuffer.pop();
}

export function getActivity(): ActivityEntry[] {
  return activityBuffer;
}
