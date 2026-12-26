export type Preferences = { emailNotifyYn: boolean; smsNotifyYn: boolean; pushNotifyYn: boolean };
export function preferences({ emailNotifyYn, smsNotifyYn, pushNotifyYn }: Preferences): Preferences {
  return { emailNotifyYn, smsNotifyYn, pushNotifyYn };
}
