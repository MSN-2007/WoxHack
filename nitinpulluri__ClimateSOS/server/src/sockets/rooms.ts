/** Socket.IO room names. Keeping them in one place avoids typos across services. */
export const rooms = {
  admin: 'admin',
  public: 'public',
  volunteers: 'volunteers',
  volunteer: (volunteerId: string) => `volunteer:${volunteerId}`,
  citizen: (profileId: string) => `citizen:${profileId}`,
  user: (userId: string) => `user:${userId}`,
  zone: (zoneId: string) => `zone:${zoneId}`,
};
