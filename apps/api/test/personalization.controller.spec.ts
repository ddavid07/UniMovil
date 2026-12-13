import { describe } from 'node:test';
import { resourceId, verifyPrivateEndpoints } from './private-controller.fixture';

describe('PersonalizationController (HU-029, HU-061..064, HU-090)', () => {
  verifyPrivateEndpoints([
    { method: 'GET', path: 'notifications', service: 'listForUser', status: 200 },
    {
      method: 'PATCH',
      path: `notifications/${resourceId}/read`,
      service: 'markRead',
      id: resourceId,
      status: 200,
    },
    {
      method: 'DELETE',
      path: `notifications/${resourceId}`,
      service: 'deleteForUser',
      id: resourceId,
      status: 204,
    },
    { method: 'DELETE', path: 'notifications', service: 'clearForUser', status: 204 },
    { method: 'GET', path: 'preferences', service: 'getPreferences', status: 200 },
    {
      method: 'PATCH',
      path: 'preferences',
      service: 'updatePreferences',
      body: { language: 'en' },
      invalidBody: { language: 'xx' },
      status: 200,
    },
    {
      method: 'POST',
      path: 'preferences/reset',
      service: 'resetPreferences',
      body: { section: 'privacy' },
      invalidBody: { section: 'unknown' },
      status: 201,
    },
    { method: 'GET', path: 'saved-routes', service: 'listSavedRoutes', status: 200 },
    {
      method: 'POST',
      path: 'saved-routes',
      service: 'createSavedRoute',
      body: {
        label: 'Ruta',
        origin: { kind: 'place', ref: 'a', label: 'Origen' },
        destination: { kind: 'stop', ref: 'b', label: 'Destino' },
        preferredMode: 'walking',
      },
      invalidBody: { label: '' },
      status: 201,
    },
    {
      method: 'PATCH',
      path: `saved-routes/${resourceId}`,
      service: 'updateSavedRoute',
      id: resourceId,
      body: { label: 'Otra' },
      invalidBody: { expectedRevision: 0 },
      status: 200,
    },
    {
      method: 'DELETE',
      path: `saved-routes/${resourceId}`,
      service: 'deleteSavedRoute',
      id: resourceId,
      status: 204,
    },
    { method: 'GET', path: 'history', service: 'listRecentHistory', status: 200 },
    {
      method: 'POST',
      path: 'history',
      service: 'recordRecentHistory',
      body: { entryType: 'search', queryText: 'Campus' },
      invalidBody: { entryType: 'search', queryText: '' },
      status: 201,
    },
    {
      method: 'DELETE',
      path: `history/${resourceId}`,
      service: 'deleteRecentHistoryEntry',
      id: resourceId,
      status: 204,
    },
    { method: 'DELETE', path: 'history', service: 'clearRecentHistory', status: 200 },
    {
      method: 'GET',
      path: 'personal-data',
      service: 'getPersonalDataOverview',
      fullActor: true,
      status: 200,
    },
  ]);
});
