import { google } from 'googleapis';

function getAuth(accessToken: string) {
  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
  );
  auth.setCredentials({ access_token: accessToken });
  return auth;
}

export interface ContactResult {
  name: string;
  email: string;
  photoUrl?: string;
  jobTitle?: string;
  organization?: string;
}

export async function searchContacts(params: {
  accessToken: string;
  query: string;
  maxResults?: number;
}): Promise<ContactResult[]> {
  const auth = getAuth(params.accessToken);
  const people = google.people({ version: 'v1', auth });

  const response = await people.people.searchContacts({
    query: params.query,
    readMask: 'names,emailAddresses,photos,organizations,occupations',
    pageSize: params.maxResults || 10,
  });

  return (response.data.results || []).flatMap(result => {
    const person = result.person;
    if (!person) return [];

    const name = person.names?.[0]?.displayName || '';
    const emails = person.emailAddresses?.map(e => e.value).filter(Boolean) as string[] || [];

    return emails.map(email => ({
      name,
      email,
      photoUrl: person.photos?.[0]?.url ?? undefined,
      jobTitle: person.occupations?.[0]?.value ?? undefined,
      organization: person.organizations?.[0]?.name ?? undefined,
    }));
  });
}

export async function getDirectoryContacts(params: {
  accessToken: string;
  query: string;
  maxResults?: number;
}): Promise<ContactResult[]> {
  const auth = getAuth(params.accessToken);
  const people = google.people({ version: 'v1', auth });

  try {
    // Search in the user's organization directory (Google Workspace)
    const response = await people.people.searchDirectoryPeople({
      query: params.query,
      readMask: 'names,emailAddresses,photos,organizations',
      sources: ['DIRECTORY_SOURCE_TYPE_DOMAIN_CONTACT', 'DIRECTORY_SOURCE_TYPE_DOMAIN_PROFILE'],
      pageSize: params.maxResults || 10,
    });

    return (response.data.people || []).flatMap(person => {
      const name = person.names?.[0]?.displayName || '';
      const emails = person.emailAddresses?.map(e => e.value).filter(Boolean) as string[] || [];

      return emails.map(email => ({
        name,
        email,
        photoUrl: person.photos?.[0]?.url ?? undefined,
        organization: person.organizations?.[0]?.name ?? undefined,
      }));
    });
  } catch {
    // Not a Google Workspace domain - fall back to regular contacts
    return searchContacts(params);
  }
}

export async function resolveEmailsByNames(params: {
  accessToken: string;
  names: string[];
}): Promise<Record<string, string>> {
  const results: Record<string, string> = {};

  for (const name of params.names) {
    try {
      const contacts = await searchContacts({
        accessToken: params.accessToken,
        query: name,
        maxResults: 3,
      });
      if (contacts.length > 0) {
        results[name] = contacts[0].email;
      }
    } catch {
      // Silently skip if contact not found
    }
  }

  return results;
}
