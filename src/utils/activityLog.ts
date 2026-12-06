export function logUserActivity(input: Record<string, any> = {}): Record<string, any> {
  return {
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    ...input,
  };
}

export function loadUserActivities(..._args: any[]): any[] {
  return [];
}
