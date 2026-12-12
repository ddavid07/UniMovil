import { getNotificationHref, getNotificationTarget } from './notification-routing';

describe('notification routing (HU-064)', () => {
  it('opens the related public notice or own incident by public identifier', () => {
    expect(getNotificationHref('notice', 'notice-campus-1')).toBe(
      '/notices?noticeId=notice-campus-1',
    );
    expect(getNotificationHref('incident', 'incident-public-1')).toBe(
      '/incidents?incidentId=incident-public-1',
    );
  });

  it('validates notification response data before navigation', () => {
    expect(
      getNotificationTarget({
        resourceType: 'notice',
        resourceId: 'notice-campus-1',
      }),
    ).toEqual({ resourceType: 'notice', resourceId: 'notice-campus-1' });
    expect(
      getNotificationTarget({ resourceType: 'https', resourceId: '//evil.test' }),
    ).toBe(null);
    expect(getNotificationTarget({ resourceType: 'incident', resourceId: '' })).toBe(
      null,
    );
  });
});
