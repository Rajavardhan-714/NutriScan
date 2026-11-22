'use client';

import React, { useEffect, useState } from 'react';
import { DietaryProfile } from '../types';
import { apiFetch } from '@/lib/apiFetch';

interface ProfileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

const MAJOR_9_ALLERGENS = [
  { id: 'milk', label: 'Milk' },
  { id: 'eggs', label: 'Eggs' },
  { id: 'fish', label: 'Fish' },
  { id: 'crustaceans', label: 'Crustaceans' },
  { id: 'tree nuts', label: 'Tree Nuts' },
  { id: 'peanuts', label: 'Peanuts' },
  { id: 'wheat', label: 'Wheat' },
  { id: 'soybeans', label: 'Soybeans' },
  { id: 'sesame', label: 'Sesame' },
];

const DEFAULT_PROFILE: DietaryProfile = {
  allergies: [],
  is_diabetic: false,
  is_vegan: false,
};

export const ProfileDrawer: React.FC<ProfileDrawerProps> = ({ isOpen, onClose }) => {
  const [profile, setProfile] = useState<DietaryProfile>(DEFAULT_PROFILE);
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Clear in-memory profile when signing out
  useEffect(() => {
    const handleSignedOut = () => {
      setProfile(DEFAULT_PROFILE);
    };
    window.addEventListener('auth:signed-out', handleSignedOut);
    return () => window.removeEventListener('auth:signed-out', handleSignedOut);
  }, []);

  useEffect(() => {
    if (isOpen) {
      apiFetch(`${API_BASE}/api/profile`)
        .then(async (res) => {
          if (!res.ok) {
            if (res.status === 401) {
              onClose();
              return DEFAULT_PROFILE;
            }
            throw new Error(`Failed to load profile: ${res.status}`);
          }
          return res.json();
        })
        .then((data) => setProfile(data))
        .catch((err) => console.error('Failed to load profile:', err));
    }
  }, [isOpen, onClose]);

  const toggleAllergy = (allergyId: string) => {
    setProfile((prev) => {
      const exists = prev.allergies.includes(allergyId);
      const updated = exists
        ? prev.allergies.filter((a) => a !== allergyId)
        : [...prev.allergies, allergyId];
      return { ...prev, allergies: updated };
    });
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await apiFetch(`${API_BASE}/api/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      });
      if (res.ok) {
        setSavedSuccess(true);
        setTimeout(() => {
          setSavedSuccess(false);
          onClose();
        }, 800);
      } else if (res.status === 401) {
        onClose();
      }
    } catch (err) {
      console.error('Failed to save profile:', err);
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-spring-in">
      <div className="w-full max-w-md glass-panel p-6 bg-neutral-900/90 border border-white/10 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-semibold text-white">Dietary Profile</h3>
          <button onClick={onClose} className="apple-button text-neutral-400 hover:text-white p-1 cursor-pointer">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Major 9 Allergies Multi-select */}
        <div className="mb-6">
          <label className="text-xs font-semibold uppercase tracking-wider text-neutral-400 block mb-3">
            Major 9 Allergies
          </label>
          <div className="grid grid-cols-3 gap-2">
            {MAJOR_9_ALLERGENS.map((allergy) => {
              const selected = profile.allergies.includes(allergy.id);
              return (
                <button
                  key={allergy.id}
                  type="button"
                  onClick={() => toggleAllergy(allergy.id)}
                  className={`apple-button py-2.5 px-2 rounded-xl text-xs font-medium border text-center transition-all cursor-pointer ${
                    selected
                      ? 'bg-red-500/20 border-red-500/50 text-red-300'
                      : 'bg-white/5 border-white/5 text-neutral-300 hover:bg-white/10'
                  }`}
                >
                  {allergy.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Dietary Toggles */}
        <div className="space-y-4 mb-6 pt-4 border-t border-white/10">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-sm font-medium text-white block">Diabetic Profile</span>
              <span className="text-xs text-neutral-400">Elevates sugar-related additives by 1 severity tier</span>
            </div>
            <button
              type="button"
              onClick={() => setProfile((p) => ({ ...p, is_diabetic: !p.is_diabetic }))}
              className={`w-12 h-6 rounded-full p-1 transition-all apple-button cursor-pointer ${
                profile.is_diabetic ? 'bg-blue-600' : 'bg-neutral-800'
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white transition-transform ${
                  profile.is_diabetic ? 'translate-x-6' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <span className="text-sm font-medium text-white block">Vegan Profile</span>
              <span className="text-xs text-neutral-400">Penalizes animal-derived ingredients (+15 penalty)</span>
            </div>
            <button
              type="button"
              onClick={() => setProfile((p) => ({ ...p, is_vegan: !p.is_vegan }))}
              className={`w-12 h-6 rounded-full p-1 transition-all apple-button cursor-pointer ${
                profile.is_vegan ? 'bg-green-600' : 'bg-neutral-800'
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white transition-transform ${
                  profile.is_vegan ? 'translate-x-6' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Actions */}
        <button
          onClick={handleSave}
          disabled={isSaving}
          className="apple-button w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-medium text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 disabled:opacity-50 cursor-pointer"
        >
          {savedSuccess ? 'Saved Preferences!' : isSaving ? 'Saving...' : 'Save Profile'}
        </button>
      </div>
    </div>
  );
};
