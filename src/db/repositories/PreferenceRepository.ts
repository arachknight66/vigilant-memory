import { db } from '../database';
import { getDefaultHlc } from '../../sync/hlc';
import type { ThemeName, TypographyProfile, UserPreferencesRecord } from '../../types/domain';

export const DEFAULT_MOBILE_TYPOGRAPHY: TypographyProfile = {
  fontFamily: 'Literata',
  fontSizePx: 18,
  lineHeight: 1.6,
  paragraphSpacingEm: 0.8,
  marginX: 20,
  marginY: 24,
  textAlign: 'justify',
  layoutMode: 'paginated',
  columns: 1,
  forcePublisherOverride: true,
};

export const DEFAULT_DESKTOP_TYPOGRAPHY: TypographyProfile = {
  fontFamily: 'Literata',
  fontSizePx: 20,
  lineHeight: 1.65,
  paragraphSpacingEm: 0.9,
  marginX: 56,
  marginY: 40,
  textAlign: 'justify',
  layoutMode: 'paginated',
  columns: 2,
  forcePublisherOverride: true,
};

export class PreferenceRepository {
  public static async getPreferences(userId: string = 'local'): Promise<UserPreferencesRecord> {
    const prefs = await db.user_preferences.get(userId);
    if (prefs) {
      return prefs;
    }
    return {
      userId,
      theme: 'sepia',
      dailyGoalMinutes: 10,
      typographyMobile: DEFAULT_MOBILE_TYPOGRAPHY,
      typographyDesktop: DEFAULT_DESKTOP_TYPOGRAPHY,
      updatedAt: '',
      hlc: '',
    };
  }

  public static async updateTheme(userId: string, theme: ThemeName): Promise<void> {
    const current = await this.getPreferences(userId);
    const now = new Date().toISOString();
    const hlc = getDefaultHlc().now();

    await db.transaction('rw', [db.user_preferences, db.sync_outbox], async () => {
      await db.user_preferences.put({
        ...current,
        theme,
        updatedAt: now,
        hlc,
      });

      if (userId !== 'local') {
        await db.sync_outbox.put({
          entityType: 'user_preferences',
          entityId: userId,
          hlc,
          createdAt: now,
        });
      }
    });
  }

  public static async updateDailyGoal(userId: string, dailyGoalMinutes: number): Promise<void> {
    const current = await this.getPreferences(userId);
    const now = new Date().toISOString();
    const hlc = getDefaultHlc().now();

    await db.transaction('rw', [db.user_preferences, db.sync_outbox], async () => {
      await db.user_preferences.put({ ...current, dailyGoalMinutes, updatedAt: now, hlc });
      if (userId !== 'local') {
        await db.sync_outbox.put({ entityType: 'user_preferences', entityId: userId, hlc, createdAt: now });
      }
    });
  }

  public static async updateTypography(
    userId: string,
    isDesktop: boolean,
    profileUpdate: Partial<TypographyProfile>,
  ): Promise<void> {
    const prefs = await this.getPreferences(userId);
    const targetKey = isDesktop ? 'typographyDesktop' : 'typographyMobile';
    const updatedProfile: TypographyProfile = {
      ...prefs[targetKey],
      ...profileUpdate,
    };

    const now = new Date().toISOString();
    const hlc = getDefaultHlc().now();

    await db.transaction('rw', [db.user_preferences, db.sync_outbox], async () => {
      await db.user_preferences.put({
        ...prefs,
        [targetKey]: updatedProfile,
        updatedAt: now,
        hlc,
      });

      if (userId !== 'local') {
        await db.sync_outbox.put({
          entityType: 'user_preferences',
          entityId: userId,
          hlc,
          createdAt: now,
        });
      }
    });
  }
}
