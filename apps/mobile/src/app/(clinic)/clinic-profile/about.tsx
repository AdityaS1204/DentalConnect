import { getMyClinicProfile, updateMyClinicProfile } from '@dc/shared';
import React from 'react';
import { AboutEditor } from '@/components/profile/about-editor';

export default function AboutClinicScreen() {
  return (
    <AboutEditor
      title="About the Clinic"
      intro="A short introduction specialists see before accepting your requests."
      placeholder="e.g. 3-chair multispecialty clinic in Kothrud, open 10am–8pm…"
      load={async (client) => (await getMyClinicProfile(client))?.about ?? null}
      save={(client, text) => updateMyClinicProfile(client, { about: text })}
    />
  );
}
