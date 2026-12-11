'use client';
import { Video, Presentation, Target, MapPin } from 'lucide-react';

export const CHECKPOINT_TYPES = [
  { value: 'QBR', label: 'QBR', icon: Presentation, isMajor: true },
  { value: 'Onboarding', label: 'Onboarding', icon: Target, isMajor: false },
  { value: 'Training', label: 'Training', icon: Video, isMajor: false },
  { value: 'Meeting', label: 'Meeting', icon: MapPin, isMajor: false }
];

export const INITIAL_FORM_DATA = {
  type: 'QBR',
  name: '',
  status: 'Scheduled',
  date: '',
  description: '',
  meeting_link: '',
  deck_shared: false,
  include_in_score: true
};
