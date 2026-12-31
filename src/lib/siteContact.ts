/** The public contact details of the Eventora team, shown on the website, login page, forms and footer. */
export const SITE = {
  phoneDisplay: '+91 9016245260',
  phoneTel: '+919016245260',
  whatsapp: '919016245260',
  email: 'mananparmar.work@gmail.com',
} as const;

export const ACCESS_MESSAGE =
  'Want to access Eventora OS? Submit your business details through our access request form. Our team will contact you shortly. If you do not receive a call from us, please contact us directly at +91 9016245260.';

export const BUSINESS_TYPES = ['Banquet Hall', 'Party Plot', 'Restaurant', 'Other'] as const;

export const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir',
  'Ladakh', 'Lakshadweep', 'Puducherry',
] as const;

/** 10-digit Indian mobile, with or without +91 / 91 / 0 in front and with spaces or dashes. Returns the 10 digits, or '' when invalid. */
export function cleanMobile(v: string): string {
  let d = v.replace(/[\s\-()]/g, '');
  if (d.length > 10) d = d.replace(/^(\+91|91|0)/, '');
  return /^[6-9]\d{9}$/.test(d) ? d : '';
}
export const isEmail = (v: string) => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v.trim());

export const waLink = (text = 'Hello, I would like to know more about Eventora OS.') => `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(text)}`;
