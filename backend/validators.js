export function cleanText(value, maxLength = 500) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLength);
}

export function cleanStringArray(value, maxItems = 25, maxItemLen = 240) {
  if (Array.isArray(value)) {
    return value
      .map((item) => cleanText(String(item ?? ''), maxItemLen))
      .filter(Boolean)
      .slice(0, maxItems);
  }
  if (typeof value === 'string') {
    return value
      .split(/\r?\n|;/)
      .map((item) => cleanText(item, maxItemLen))
      .filter(Boolean)
      .slice(0, maxItems);
  }
  return [];
}

export function sanitizeUrl(url, { allowRelativeUpload = false } = {}) {
  const raw = cleanText(url, 600);
  if (!raw) return '';
  if (allowRelativeUpload && /^\/uploads\/pdfs\/[a-zA-Z0-9._-]+\.pdf$/.test(raw)) {
    return raw;
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function normalizeMobile(input) {
  const digits = String(input ?? '').replace(/\D/g, '');
  const trimmed = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  return /^[6-9]\d{9}$/.test(trimmed) ? trimmed : '';
}

export function isValidEmail(input) {
  const value = cleanText(input, 160);
  if (!value) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

export function detectSensitiveData(text) {
  const content = String(text ?? '');
  if (!content) return null;

  if (/(?<!\d)\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)/.test(content)) {
    return 'Privacy Guard: Never enter a 12-digit Aadhaar number in online forms. Bring documents safely in person.';
  }
  if (/\b[A-Za-z]{5}\d{4}[A-Za-z]\b/.test(content)) {
    return 'Privacy Guard: Never enter a PAN number in public inquiry forms.';
  }
  if (/\b(otp|one time password|mpin|pin|password)\s*(is|:|=)?\s*\d{4,8}\b/i.test(content)) {
    return 'Security Guard: Never share OTPs, PINs, or passwords online.';
  }
  return null;
}

const CONTACT_METHODS = new Set(['WhatsApp', 'Phone Call', 'Email', 'Walk-In Center Visit']);

export function validateInquiryPayload(body) {
  const errors = [];
  const customerName = cleanText(body?.customerName ?? body?.customer_name, 80);
  const mobile = normalizeMobile(body?.mobile);
  const email = cleanText(body?.email, 160);
  const serviceCategory = cleanText(body?.serviceCategory ?? body?.service_category, 100);
  const serviceRequired = cleanText(body?.serviceRequired ?? body?.service_required, 140);
  const message = cleanText(body?.message, 1200);
  const preferredContactMethod = CONTACT_METHODS.has(body?.preferredContactMethod)
    ? body.preferredContactMethod
    : 'WhatsApp';
  const inquiryType = body?.inquiryType === 'contact_message' ? 'contact_message' : 'service_inquiry';

  // Simple honeypot anti-spam trap (hidden field must remain empty)
  if (cleanText(body?.websiteHoneypot, 50)) {
    errors.push('Spam check failed.');
  }

  if (customerName.length < 2) errors.push('Please enter your full name (minimum 2 characters).');
  if (!mobile) errors.push('Please enter a valid 10-digit Indian mobile number.');
  if (!isValidEmail(email)) errors.push('Please enter a valid email address or leave blank.');
  if (!serviceCategory) errors.push('Please select a service category.');
  if (!serviceRequired) errors.push('Please enter or select the service name.');

  const sensitiveError = detectSensitiveData(`${customerName} ${serviceRequired} ${message}`);
  if (sensitiveError) errors.push(sensitiveError);

  return {
    valid: errors.length === 0,
    errors,
    data: {
      customerName,
      mobile,
      email,
      serviceCategory,
      serviceRequired,
      message,
      preferredContactMethod,
      inquiryType
    }
  };
}

const VALID_SECTION_TYPES = new Set([
  'job',
  'admission',
  'lnmu_update',
  'university_update',
  'result',
  'admit_card',
  'answer_key',
  'cutoff',
  'exam_notice',
  'scholarship',
  'scheme'
]);

const VALID_STATUSES = new Set([
  'Active',
  'Upcoming',
  'Closing Soon',
  'Expired',
  'Application Open',
  'Application Closed',
  'Admit Card Available',
  'Answer Key Released',
  'Result Declared'
]);

const VALID_APPROVALS = new Set(['Published', 'Pending Review', 'Archived']);

export function validateNotificationPayload(body) {
  const errors = [];
  const sectionType = cleanText(body?.sectionType ?? body?.section_type, 30);
  const subCategory = cleanText(body?.subCategory ?? body?.sub_category, 90);
  const title = cleanText(body?.title, 220);
  const titleHi = cleanText(body?.titleHi ?? body?.title_hi, 260);
  const department = cleanText(body?.department, 160);
  const advtNumber = cleanText(body?.advtNumber ?? body?.advt_number, 90);
  const recruitmentType = cleanText(body?.recruitmentType ?? body?.recruitment_type, 80);
  const stateName = cleanText(body?.stateName ?? body?.state_name, 60) || 'Bihar / All India';
  const courseOrLevel = cleanText(body?.courseOrLevel ?? body?.course_or_level, 120);
  const sessionYear = cleanText(body?.sessionYear ?? body?.session_year, 60);
  const vacancies = cleanText(body?.vacancies, 100);
  const qualification = cleanText(body?.qualification, 220);
  const ageLimit = cleanText(body?.ageLimit ?? body?.age_limit, 160);
  const startDate = cleanText(body?.startDate ?? body?.start_date, 50);
  const lastDate = cleanText(body?.lastDate ?? body?.last_date, 50);
  const examOrResultDate = cleanText(body?.examOrResultDate ?? body?.exam_or_result_date, 120);
  const applicationFee = cleanText(body?.applicationFee ?? body?.application_fee, 180);
  const selectionProcess = cleanText(body?.selectionProcess ?? body?.selection_process, 300);
  const eligibility = cleanText(body?.eligibility, 450);
  const requiredDocs = cleanStringArray(body?.requiredDocs ?? body?.required_docs, 20, 200);
  const instructions = cleanText(body?.instructions, 1200);
  const status = VALID_STATUSES.has(body?.status) ? body.status : 'Active';
  const approvalStatus = VALID_APPROVALS.has(body?.approvalStatus ?? body?.approval_status)
    ? (body.approvalStatus ?? body.approval_status)
    : 'Published';
  const officialApplyUrl = sanitizeUrl(body?.officialApplyUrl ?? body?.official_apply_url);
  const notificationPdfUrl = sanitizeUrl(body?.notificationPdfUrl ?? body?.notification_pdf_url, {
    allowRelativeUpload: true
  });
  const sourceUrl = sanitizeUrl(body?.sourceUrl ?? body?.source_url);
  const sourceName = cleanText(body?.sourceName ?? body?.source_name, 120);
  const publishedDate = cleanText(body?.publishedDate ?? body?.published_date, 40) || new Date().toISOString().slice(0, 10);
  const lastVerifiedDate = cleanText(body?.lastVerifiedDate ?? body?.last_verified_date, 40) || new Date().toISOString().slice(0, 10);
  const isFeatured = body?.isFeatured || body?.is_featured ? 1 : 0;

  if (!VALID_SECTION_TYPES.has(sectionType)) errors.push('Invalid notification section type.');
  if (title.length < 3) errors.push('Notification title is required (minimum 3 characters).');
  if (!department) errors.push('Department / Board / University name is required.');
  if (!officialApplyUrl && !sourceUrl) {
    errors.push('An authentic official website URL or source URL (https://...) is required.');
  }

  return {
    valid: errors.length === 0,
    errors,
    data: {
      sectionType,
      subCategory: subCategory || 'Official Update',
      title,
      titleHi,
      department,
      advtNumber,
      recruitmentType,
      stateName,
      courseOrLevel,
      sessionYear,
      vacancies,
      qualification,
      ageLimit,
      startDate,
      lastDate,
      examOrResultDate,
      applicationFee,
      selectionProcess,
      eligibility,
      requiredDocs,
      instructions,
      status,
      approvalStatus,
      officialApplyUrl: officialApplyUrl || sourceUrl,
      notificationPdfUrl,
      sourceUrl: sourceUrl || officialApplyUrl,
      sourceName: sourceName || department,
      publishedDate,
      lastVerifiedDate,
      isFeatured
    }
  };
}

export function validateServicePayload(body) {
  const errors = [];
  const categoryCode = cleanText(body?.categoryCode ?? body?.category_code, 2).toUpperCase();
  const categoryMap = {
    A: 'Identity Services',
    B: 'Bihar RTPS & Certificates',
    C: 'Education Services',
    D: 'Government Jobs',
    E: 'Transport',
    F: 'Financial & Public Services',
    G: 'Bihar Services',
    H: 'Cyber Cafe Services'
  };

  if (!categoryMap[categoryCode]) errors.push('Category code must be A through H.');

  const title = cleanText(body?.title, 120);
  const titleHi = cleanText(body?.titleHi ?? body?.title_hi, 140);
  const shortDesc = cleanText(body?.shortDesc ?? body?.short_desc, 360);
  const iconName = cleanText(body?.iconName ?? body?.icon_name, 40) || 'file-text';
  const requiredDocs = cleanStringArray(body?.requiredDocs ?? body?.required_docs, 20, 180);
  const eligibility = cleanText(body?.eligibility, 320) || 'As per official eligibility rules';
  const processSteps = cleanStringArray(body?.processSteps ?? body?.process_steps, 10, 220);
  const rawUrl = cleanText(body?.officialUrl ?? body?.official_url, 500);
  const officialUrl = rawUrl ? sanitizeUrl(rawUrl) : '';
  if (rawUrl && !officialUrl) errors.push('Official URL must start with https:// or http://.');

  const officialPortalName = cleanText(body?.officialPortalName ?? body?.official_portal_name, 120);
  const govtFee = cleanText(body?.govtFee ?? body?.govt_fee, 160) || 'As per official portal (if applicable)';
  const centerCharge = cleanText(body?.centerCharge ?? body?.center_charge, 160) || 'Transparent facilitation charge confirmed before filing';
  const turnaroundTime = cleanText(body?.turnaroundTime ?? body?.turnaround_time, 80) || 'Same day filing';
  const status = cleanText(body?.status, 20) === 'Inactive' ? 'Inactive' : 'Active';
  const isFeatured = body?.isFeatured || body?.is_featured ? 1 : 0;

  if (title.length < 2) errors.push('Service title is required.');
  if (shortDesc.length < 8) errors.push('Description must be at least 8 characters.');

  return {
    valid: errors.length === 0,
    errors,
    data: {
      categoryCode,
      categoryName: categoryMap[categoryCode] || 'Services',
      title,
      titleHi,
      iconName,
      shortDesc,
      requiredDocs,
      eligibility,
      processSteps: processSteps.length ? processSteps : [
        'Verify original documents and eligibility at Kripyansh Cyber Hub.',
        'Scan and prepare digital photo, signature, and PDFs cleanly.',
        'Review on-screen preview and submit via official portal.',
        'Receive official acknowledgement receipt and tracking guidance.'
      ],
      officialUrl,
      officialPortalName: officialPortalName || (officialUrl ? 'Official Portal' : 'In-Center Service'),
      govtFee,
      centerCharge,
      turnaroundTime,
      status,
      isFeatured
    }
  };
}

export function sanitizeImageUrl(url) {
  const raw = cleanText(url, 600);
  if (!raw) return '';
  if (/^\/uploads\/images\/[a-zA-Z0-9._-]+\.(?:jpg|jpeg|png|webp)$/i.test(raw)) {
    return raw;
  }
  if (/^assets\/images\/[a-zA-Z0-9._-]+\.(?:jpg|jpeg|png|webp|svg)$/i.test(raw)) {
    return raw;
  }
  return sanitizeUrl(raw);
}

const GALLERY_CATEGORIES = new Set([
  'Digital Center',
  'Printing & Photo',
  'Creative & Design',
  'Stationery & Supplies',
  'Certificates & Forms'
]);

export function validateGalleryPayload(body) {
  const errors = [];
  const title = cleanText(body?.title, 140);
  const titleHi = cleanText(body?.titleHi ?? body?.title_hi, 160);
  const rawCat = cleanText(body?.category, 60) || 'Digital Center';
  const category = GALLERY_CATEGORIES.has(rawCat) ? rawCat : 'Digital Center';
  const caption = cleanText(body?.caption, 320);
  const captionHi = cleanText(body?.captionHi ?? body?.caption_hi, 340);
  const imageUrl = sanitizeImageUrl(body?.imageUrl ?? body?.image_url);
  const parsedSort = Number.parseInt(body?.sortOrder ?? body?.sort_order, 10);
  const sortOrder = Number.isFinite(parsedSort) && parsedSort >= 0 && parsedSort <= 9999 ? parsedSort : 10;
  const status = cleanText(body?.status, 20) === 'Hidden' ? 'Hidden' : 'Active';

  if (title.length < 2) errors.push('Gallery photo title is required.');
  if (!imageUrl) errors.push('Valid image path (/uploads/images/..., assets/images/..., or https:// URL) is required.');

  return {
    valid: errors.length === 0,
    errors,
    data: {
      title,
      titleHi,
      category,
      caption,
      captionHi,
      imageUrl,
      sortOrder,
      status
    }
  };
}

const SOCIAL_PLATFORM_DEFAULTS = {
  youtube: '#FF0000',
  instagram: '#E4405F',
  facebook: '#1877F2',
  linkedin: '#0A66C2',
  telegram: '#26A5E4',
  website: '#0D6EFD',
  whatsapp: '#16A34A',
  x: '#0F172A',
  github: '#1E293B',
  custom: '#0E4DA4'
};

export function validateSocialLinkPayload(body) {
  const errors = [];
  const platformName = cleanText(body?.platformName ?? body?.platform_name, 50);
  const rawKey = cleanText(body?.platformKey ?? body?.platform_key, 24).toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const inferredKey = platformName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const platformKey = SOCIAL_PLATFORM_DEFAULTS[rawKey]
    ? rawKey
    : (SOCIAL_PLATFORM_DEFAULTS[inferredKey] ? inferredKey : 'custom');

  const handleText = cleanText(body?.handleText ?? body?.handle_text, 100);
  const rawUrl = cleanText(body?.profileUrl ?? body?.profile_url, 500);
  const profileUrl = rawUrl ? sanitizeUrl(rawUrl) : '';
  const isActive = body?.isActive === false || body?.isActive === 0 || body?.is_active === 0 || body?.isActive === '0' ? 0 : 1;

  const rawColor = cleanText(body?.badgeColor ?? body?.badge_color, 12);
  const badgeColor = /^#[0-9a-fA-F]{6}$/.test(rawColor)
    ? rawColor
    : (SOCIAL_PLATFORM_DEFAULTS[platformKey] || '#0D6EFD');

  const parsedSort = Number.parseInt(body?.sortOrder ?? body?.sort_order, 10);
  const sortOrder = Number.isFinite(parsedSort) && parsedSort >= 0 && parsedSort <= 9999 ? parsedSort : 10;

  if (platformName.length < 2) errors.push('Platform name is required (at least 2 characters).');
  if (rawUrl && !profileUrl) errors.push('Profile URL must start with https:// or http://.');
  if (isActive && !profileUrl) errors.push('Active social links require a valid https:// or http:// URL.');

  return {
    valid: errors.length === 0,
    errors,
    data: {
      platformName,
      platformKey,
      handleText,
      profileUrl,
      badgeColor,
      sortOrder,
      isActive
    }
  };
}
