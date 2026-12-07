import { getMyConsultantProfile, updateMyConsultantProfile } from '@dc/shared';
import React from 'react';
import { AboutEditor } from '@/components/profile/about-editor';

export default function AboutMeScreen() {
  return (
    <AboutEditor
      title="About Me"
      intro="A short introduction clinics see on your profile."
      placeholder="e.g. Periodontist with 8 years of experience in flap surgery and implants…"
      load={async (client) => (await getMyConsultantProfile(client))?.bio ?? null}
      save={(client, text) => updateMyConsultantProfile(client, { bio: text })}
    />
  );
}
