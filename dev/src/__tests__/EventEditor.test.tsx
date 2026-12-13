import { Alert } from "react-native";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import EventEditor from "../../app/event/[id]";
import { ApiError } from "../api";
import { EVENT_ACTIVITIES_MAX, OUTSIDE_EVENT, type Event } from "../../../shared/events";
import { places as samples } from "../../../mobile/src/data/mock";
import { fakeApi, renderApp, resetKit, signedIn } from "./testkit";

const fiesta: Event = {
  id: "bato-fiesta-ab12",
  areaId: "bato",
  title: "Bato Fiesta",
  images: ["https://cdn.example.com/a.jpg"],
  start: "2026-12-08",
  end: "2026-12-21",
  details: "Two weeks of fun.",
  activities: [
    { title: "Parade", date: "2026-12-12", time: "08:00", venue: "Port", featured: true },
    { title: "Closing", date: "2026-12-20", time: "19:00", venue: "Plaza" },
  ],
  partnerPlaceIds: ["bato-2"],
  sponsors: ["Sponsor A"],
};

async function open(id: string) {
  jest.mocked(useLocalSearchParams).mockReturnValue({ id } as never);
  await renderApp(<EventEditor />);
  await screen.findByTestId("save");
  if (id !== "new") await waitFor(() => expect(screen.getByTestId("field-title").props.value).toBe(fiesta.title));
}

const type = async (testID: string, text: string) => fireEvent.changeText(screen.getByTestId(testID), text);
const press = async (testID: string) => fireEvent.press(screen.getByTestId(testID));

// Opens a date or time field and answers the phone's picker with the given moment.
async function pick(testID: string, when: Date) {
  await press(testID);
  const picker = await screen.findByTestId("time-picker");
  await act(async () => picker.props.onChange({ type: "set" }, when));
}

function pressAlert(label: string) {
  const calls = jest.mocked(Alert.alert).mock.calls;
  const b = (calls[calls.length - 1][2] ?? []).find((x) => x.text === label);
  if (!b) throw new Error(`no alert button "${label}"`);
  b.onPress?.();
}

describe("Event editor", () => {
  beforeEach(() => {
    resetKit();
    signedIn();
    jest.mocked(router.back).mockClear();
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
    fakeApi.listPlaces.mockResolvedValue({ version: 1, places: samples });
    fakeApi.listEvents.mockResolvedValue({ version: 1, events: [fiesta] });
    fakeApi.createEvent.mockImplementation(async (e) => ({ ...e, id: "bato-new-0000" }));
    fakeApi.updateEvent.mockImplementation(async (id, e) => ({ ...e, id }));
    fakeApi.uploadPhoto.mockImplementation(async () => "https://api.test/v1/photos/1-abcdefgh.jpg");
  });
  afterEach(() => jest.restoreAllMocks());

  it("offers every listed town, marking hidden ones", async () => {
    fakeApi.listTowns.mockResolvedValue({
      version: 1,
      towns: [{ id: "bato", name: "Bato", shown: true }, { id: "tabango", name: "Tabango", shown: false }],
    });
    await open("new");
    expect(await screen.findByTestId("area-tabango")).toHaveTextContent("Tabango (hidden)");
    expect(screen.queryByTestId("area-matalom")).toBeNull();
  });

  it("a new event with a title, town and dates is created", async () => {
    await open("new");
    await type("field-title", "  Night Run  ");
    await press("area-bato");
    await pick("date-start", new Date(2026, 11, 14));
    await pick("date-end", new Date(2026, 11, 15));
    expect(screen.getByText("Dec 14")).toBeTruthy();
    await press("save");
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(fakeApi.createEvent).toHaveBeenCalledWith({
      areaId: "bato",
      title: "Night Run",
      images: [],
      start: "2026-12-14",
      end: "2026-12-15",
      details: "",
      activities: [],
      partnerPlaceIds: [],
      sponsors: [],
    });
  });

  it("the Home banner chips: shown until switched to hidden, and kept after it ends when asked", async () => {
    await open(fiesta.id);
    expect(screen.getByText("SHOWN")).toBeTruthy();
    expect(screen.getByTestId("banner-keep").props.accessibilityState).toMatchObject({ checked: false });
    expect(screen.getByText("Leaves the banner the day after it ends, unless kept.")).toBeTruthy();
    await press("banner-shown");
    expect(screen.getByText("HIDDEN")).toBeTruthy();
    await press("banner-keep");
    expect(screen.getByTestId("banner-keep").props.accessibilityState).toMatchObject({ checked: true });
    await press("save");
    await waitFor(() => expect(fakeApi.updateEvent).toHaveBeenCalled());
    expect(fakeApi.updateEvent.mock.calls[0][1]).toMatchObject({ bannerHidden: true, bannerKeep: true });
  });

  it("an event saved without touching the banner chips sends no banner settings", async () => {
    await open(fiesta.id);
    await press("save");
    await waitFor(() => expect(fakeApi.updateEvent).toHaveBeenCalled());
    const sent = fakeApi.updateEvent.mock.calls[0][1];
    expect("bannerHidden" in sent || "bannerKeep" in sent).toBe(false);
  });

  it("missing fields show the shared errors and send nothing", async () => {
    await open("new");
    await press("save");
    expect(await screen.findByText("Title is required.")).toBeTruthy();
    expect(screen.getByText("Town is required.")).toBeTruthy();
    expect(screen.getByText("Pick a start date.")).toBeTruthy();
    expect(fakeApi.createEvent).not.toHaveBeenCalled();
  });

  it("an activity row is saved with its day, times, venue and main flag", async () => {
    await open(fiesta.id);
    await press("activities-add");
    await type("activity-2-title", "Night Market");
    await press("activity-2-day-2026-12-13");
    await pick("activity-2-time", new Date(2026, 11, 13, 18, 30));
    await pick("activity-2-endTime", new Date(2026, 11, 13, 2, 0));
    await type("activity-2-venue", "Plaza");
    await press("activity-2-featured");
    await press("save");
    await waitFor(() => expect(fakeApi.updateEvent).toHaveBeenCalled());
    expect(fakeApi.updateEvent.mock.calls[0][1].activities[2]).toEqual({
      title: "Night Market",
      date: "2026-12-13",
      time: "18:30",
      endTime: "02:00",
      venue: "Plaza",
      featured: true,
    });
  });

  it("making an activity the main one for its day unmarks the old one", async () => {
    await open(fiesta.id);
    await press("activities-add");
    await type("activity-2-title", "Mass");
    await press("activity-2-day-2026-12-12");
    await pick("activity-2-time", new Date(2026, 11, 12, 6, 0));
    await type("activity-2-venue", "Church");
    await press("activity-2-featured");
    await press("save");
    await waitFor(() => expect(fakeApi.updateEvent).toHaveBeenCalled());
    const sent = fakeApi.updateEvent.mock.calls[0][1].activities;
    expect(sent[0].featured).toBeUndefined();
    expect(sent[2].featured).toBe(true);
  });

  it("partners are found by name, added and removed", async () => {
    await open("new");
    await type("partner-search", "resort");
    await press("partner-bato-1");
    expect(screen.getByTestId("partner-remove-bato-1")).toBeTruthy();
    expect(screen.queryByTestId("partner-bato-1")).toBeNull();
    await press("partner-remove-bato-1");
    expect(screen.queryByTestId("partner-remove-bato-1")).toBeNull();
  });

  it("an existing event shows its partner and sponsors, and edits to them are saved", async () => {
    await open(fiesta.id);
    expect(screen.getByTestId("partner-remove-bato-2")).toBeTruthy();
    expect(screen.getByTestId("sponsors-0").props.value).toBe("Sponsor A");
    await press("sponsors-add");
    await type("sponsors-1", "Sponsor B");
    await press("partner-remove-bato-2");
    await press("save");
    await waitFor(() => expect(fakeApi.updateEvent).toHaveBeenCalled());
    const sent = fakeApi.updateEvent.mock.calls[0][1];
    expect(sent.sponsors).toEqual(["Sponsor A", "Sponsor B"]);
    expect(sent.partnerPlaceIds).toEqual([]);
  });

  it("shortening the event flags the activities left outside and blocks Save, dropping nothing", async () => {
    await open(fiesta.id);
    await pick("date-end", new Date(2026, 11, 15));
    expect(screen.getAllByText(OUTSIDE_EVENT)).toHaveLength(1);
    expect(screen.getByTestId("activity-1-title").props.value).toBe("Closing");
    await press("save");
    expect(fakeApi.updateEvent).not.toHaveBeenCalled();
    // Moving the end back brings the row inside again, and Save works.
    await pick("date-end", new Date(2026, 11, 21));
    expect(screen.queryByText(OUTSIDE_EVENT)).toBeNull();
    await press("save");
    await waitFor(() => expect(fakeApi.updateEvent).toHaveBeenCalled());
    expect(fakeApi.updateEvent.mock.calls[0][1].activities).toHaveLength(2);
  });

  it("no more activities can be added at the limit", async () => {
    const full = {
      ...fiesta,
      activities: Array.from({ length: EVENT_ACTIVITIES_MAX }, (_, i) => ({ title: `A${i}`, date: "2026-12-12", time: "08:00", venue: "Plaza" })),
    };
    fakeApi.listEvents.mockResolvedValue({ version: 1, events: [full] });
    jest.mocked(useLocalSearchParams).mockReturnValue({ id: fiesta.id } as never);
    await renderApp(<EventEditor />);
    await waitFor(() => expect(screen.getByTestId("activities-add").props.accessibilityState.disabled).toBe(true));
  });

  it("phone photos, the cover's and an activity's, are uploaded before saving", async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [{ uri: "content://gallery/1" }] } as never);
    fakeApi.uploadPhoto
      .mockResolvedValueOnce("https://api.test/v1/photos/1-cover.jpg")
      .mockResolvedValueOnce("https://api.test/v1/photos/1-act.jpg");
    await open(fiesta.id);
    await press("photo-add-gallery");
    await waitFor(() => expect(screen.getByTestId("photo-1")).toBeTruthy());
    await press("activity-0-photo");
    await waitFor(() => expect(screen.getByTestId("activity-0-photo-remove")).toBeTruthy());
    await press("save");
    await waitFor(() => expect(fakeApi.updateEvent).toHaveBeenCalled());
    expect(fakeApi.uploadPhoto).toHaveBeenCalledTimes(2);
    const sent = fakeApi.updateEvent.mock.calls[0][1];
    expect(sent.images).toEqual(["https://cdn.example.com/a.jpg", "https://api.test/v1/photos/1-cover.jpg"]);
    expect(sent.activities[0].image).toBe("https://api.test/v1/photos/1-act.jpg");
  });

  it("delete asks first, naming the event", async () => {
    await open(fiesta.id);
    await press("delete");
    expect(jest.mocked(Alert.alert).mock.calls.at(-1)![0]).toBe("Delete Bato Fiesta?");
    await act(async () => pressAlert("Delete"));
    expect(fakeApi.deleteEvent).toHaveBeenCalledWith(fiesta.id);
    await waitFor(() => expect(router.back).toHaveBeenCalled());
  });

  it("field errors from the backend show next to their fields", async () => {
    fakeApi.updateEvent.mockRejectedValueOnce(new ApiError("invalid", { "activities.0.venue": "Too long." }));
    await open(fiesta.id);
    await press("save");
    expect(await screen.findByText("Too long.")).toBeTruthy();
    expect(screen.getByText("Please fix the fields marked below.")).toBeTruthy();
  });

  it("an event deleted elsewhere says so instead of showing a blank form", async () => {
    fakeApi.listEvents.mockResolvedValue({ version: 1, events: [] });
    jest.mocked(useLocalSearchParams).mockReturnValue({ id: fiesta.id } as never);
    await renderApp(<EventEditor />);
    expect(await screen.findByText("This event was deleted elsewhere.")).toBeTruthy();
    expect(screen.queryByTestId("save")).toBeNull();
  });
});

describe("Event editor: partners and caps", () => {
  beforeEach(() => {
    resetKit();
    signedIn();
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
    fakeApi.listPlaces.mockResolvedValue({ version: 1, places: samples });
    fakeApi.listEvents.mockResolvedValue({ version: 1, events: [fiesta] });
  });
  afterEach(() => jest.restoreAllMocks());

  it("the partner list starts with the event's town, before anything is typed", async () => {
    await open("new");
    expect(screen.queryByTestId("partner-bato-1")).toBeNull();
    await press("area-bato");
    expect(screen.getByTestId("partner-bato-1")).toBeTruthy();
    expect(screen.queryByTestId("partner-matalom-1")).toBeNull();
  });

  it("if places can't load, partners aren't shown as deleted", async () => {
    fakeApi.listPlaces.mockRejectedValue(new ApiError("offline"));
    await open(fiesta.id);
    expect(await screen.findByText("Couldn't load places.")).toBeTruthy();
    expect(screen.queryByText("Deleted place")).toBeNull();
  });

  it("a partner whose place really is gone says so", async () => {
    fakeApi.listEvents.mockResolvedValue({ version: 1, events: [{ ...fiesta, partnerPlaceIds: ["gone-1"] }] });
    await open(fiesta.id);
    expect(await screen.findByText("Deleted place")).toBeTruthy();
  });

  it("no more photos at 12, and no more sponsors at 30", async () => {
    const full = {
      ...fiesta,
      images: Array.from({ length: 12 }, (_, i) => `https://cdn.example.com/${i}.jpg`),
      sponsors: Array.from({ length: 30 }, (_, i) => `Sponsor ${i}`),
    };
    fakeApi.listEvents.mockResolvedValue({ version: 1, events: [full] });
    await open(fiesta.id);
    expect(screen.getByTestId("photo-add-gallery").props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId("photo-add-camera").props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId("sponsors-add").props.accessibilityState.disabled).toBe(true);
  });
});
