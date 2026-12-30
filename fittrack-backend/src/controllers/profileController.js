import { getProfileByUserId, upsertProfile } from '../services/profileService.js';

export function createProfileController({ getPool }) {
  return {
    async get(request, response, next) {
      try {
        const profile = await getProfileByUserId(getPool(), request.user.id);
        return response.status(200).json({
          success: true,
          message: profile ? 'Profile retrieved successfully' : 'Profile not found',
          data: { profile }
        });
      } catch (error) {
        return next(error);
      }
    },

    async upsert(request, response, next) {
      try {
        const { age, gender, height, weight, activity_level } = request.body;
        const { profile, created } = await upsertProfile(getPool(), request.user.id, {
          age,
          gender,
          height,
          weight,
          activity_level
        });

        return response.status(created ? 201 : 200).json({
          success: true,
          message: created ? 'Profile created successfully' : 'Profile updated successfully',
          data: { profile }
        });
      } catch (error) {
        return next(error);
      }
    }
  };
}
