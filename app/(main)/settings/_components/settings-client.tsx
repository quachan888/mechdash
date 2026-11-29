'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Save, Loader2, User, Lock } from 'lucide-react';
import { toast } from 'sonner';
import SettingsBackupCard from './settings-backup-card';
import RateTimeline from './rate-timeline';

interface UserProfile {
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  name: string;
}

export default function SettingsClient() {
  const [profile, setProfile] = useState<UserProfile>({
    firstName: '',
    lastName: '',
    username: '',
    email: '',
    name: '',
  });
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);

  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordSaving, setPasswordSaving] = useState(false);

  const fetchProfile = useCallback(async () => {
    try {
      const res = await fetch('/api/profile');
      const data = await res?.json?.();
      if (data?.user) {
        setProfile({
          firstName: data.user.firstName ?? '',
          lastName: data.user.lastName ?? '',
          username: data.user.username ?? '',
          email: data.user.email ?? '',
          name: data.user.name ?? '',
        });
      }
    } catch {
      toast.error('Failed to load profile');
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const saveProfile = async () => {
    setProfileSaving(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      });
      const data = await res?.json?.();

      if (res?.ok) {
        toast.success('Profile updated!');
      } else {
        toast.error(data?.error ?? 'Failed to update profile');
      }
    } catch {
      toast.error('Failed to update profile');
    } finally {
      setProfileSaving(false);
    }
  };

  const changePassword = async () => {
    if (!passwords.currentPassword || !passwords.newPassword) {
      toast.error('Current and new password are required');
      return;
    }
    if (passwords.newPassword !== passwords.confirmPassword) {
      toast.error('New passwords do not match');
      return;
    }
    if (passwords.newPassword.length < 6) {
      toast.error('New password must be at least 6 characters');
      return;
    }

    setPasswordSaving(true);
    try {
      const res = await fetch('/api/profile/password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: passwords.currentPassword,
          newPassword: passwords.newPassword,
        }),
      });

      const data = await res?.json?.();

      if (res?.ok) {
        toast.success('Password changed!');
        setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      } else {
        toast.error(data?.error ?? 'Failed to change password');
      }
    } catch {
      toast.error('Failed to change password');
    } finally {
      setPasswordSaving(false);
    }
  };

  if (profileLoading) {
    return (
      <div className="p-6 flex items-center justify-center h-64">
        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-6 space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#1f3b63]">Settings</h1>
        <p className="text-muted-foreground text-xs sm:text-sm">
          Manage your profile, password, hourly rates, and backup
        </p>
      </div>

      <Card className="shadow-md">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <User className="h-5 w-5 text-sky-500" /> Profile Information
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-muted-foreground">First Name</label>
              <Input
                value={profile.firstName}
                onChange={(e: any) => setProfile((p) => ({ ...p, firstName: e?.target?.value ?? '' }))}
                placeholder="First name"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Last Name</label>
              <Input
                value={profile.lastName}
                onChange={(e: any) => setProfile((p) => ({ ...p, lastName: e?.target?.value ?? '' }))}
                placeholder="Last name"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Username</label>
              <Input
                value={profile.username}
                onChange={(e: any) => setProfile((p) => ({ ...p, username: e?.target?.value ?? '' }))}
                placeholder="Username"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Email</label>
              <Input
                value={profile.email}
                onChange={(e: any) => setProfile((p) => ({ ...p, email: e?.target?.value ?? '' }))}
                placeholder="Email"
                type="email"
              />
            </div>
          </div>

          <Button
            onClick={saveProfile}
            className="bg-[#1f3b63] hover:bg-[#2a4d7a]"
            disabled={profileSaving}
          >
            {profileSaving ? (
              <Loader2 className="h-4 w-4 mr-1 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-1" />
            )}
            Save Profile
          </Button>
        </CardContent>
      </Card>

      <Card className="shadow-md">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Lock className="h-5 w-5 text-amber-500" /> Change Password
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <label className="text-xs text-muted-foreground">Current Password</label>
            <Input
              type="password"
              value={passwords.currentPassword}
              onChange={(e: any) => setPasswords((p) => ({ ...p, currentPassword: e?.target?.value ?? '' }))}
              placeholder="Current password"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-muted-foreground">New Password</label>
              <Input
                type="password"
                value={passwords.newPassword}
                onChange={(e: any) => setPasswords((p) => ({ ...p, newPassword: e?.target?.value ?? '' }))}
                placeholder="New password"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Confirm New Password</label>
              <Input
                type="password"
                value={passwords.confirmPassword}
                onChange={(e: any) => setPasswords((p) => ({ ...p, confirmPassword: e?.target?.value ?? '' }))}
                placeholder="Confirm password"
              />
            </div>
          </div>

          <Button
            onClick={changePassword}
            className="bg-amber-600 hover:bg-amber-700 text-white"
            disabled={passwordSaving}
          >
            {passwordSaving ? (
              <Loader2 className="h-4 w-4 mr-1 animate-spin" />
            ) : (
              <Lock className="h-4 w-4 mr-1" />
            )}
            Change Password
          </Button>
        </CardContent>
      </Card>

      <RateTimeline />

      <SettingsBackupCard />
    </div>
  );
}
