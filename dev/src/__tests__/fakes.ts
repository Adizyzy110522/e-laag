// Stand-ins used by jest.setup.js. Kept free of app imports, so loading them can't loop back
// into the code they replace.
export const memoryStore = new Map<string, string>();

export const fakeApi = {
  signIn: jest.fn(),
  listPlaces: jest.fn(),
  createPlace: jest.fn(),
  updatePlace: jest.fn(),
  deletePlace: jest.fn(),
  listEvents: jest.fn(),
  createEvent: jest.fn(),
  updateEvent: jest.fn(),
  deleteEvent: jest.fn(),
  listInquiries: jest.fn(),
  setInquiryDone: jest.fn(),
  deleteInquiry: jest.fn(),
    getPresence: jest.fn(),
    setPresence: jest.fn(),
  uploadPhoto: jest.fn(),
  listTowns: jest.fn(),
  saveTowns: jest.fn(),
  getStats: jest.fn(),
};
