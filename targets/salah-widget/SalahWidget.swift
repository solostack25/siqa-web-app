import SwiftUI
import WidgetKit

// Siqa salah widget. The app (lib/prayerWidget.ios.ts) writes the next 30 days
// of prayer times into the shared App Group; this widget only reads and shows
// them, so it keeps working offline and flips prayer to prayer on its own.

private let appGroup = "group.com.solostack.siqa"
private let storageKey = "salah_times"

// MARK: - Data

struct SalahItem: Codable, Hashable {
  let d: String   // prayer day, yyyy-mm-dd
  let k: String   // fajr, dhuhr, asr, maghrib, isha
  let n: String   // display name (Dhuhr shows as Jumu'ah on Fridays)
  let t: Double   // unix seconds
  var date: Date { Date(timeIntervalSince1970: t) }
}

struct SalahPayload: Codable {
  let v: Int
  let loc: String?
  let items: [SalahItem]
  let done: [String: [String]]?   // prayer day -> prayers checked off in the Salah Tracker
}

func loadPayload() -> SalahPayload? {
  guard let raw = UserDefaults(suiteName: appGroup)?.string(forKey: storageKey),
        let data = raw.data(using: .utf8) else { return nil }
  return try? JSONDecoder().decode(SalahPayload.self, from: data)
}

struct SalahEntry: TimelineEntry {
  let date: Date
  let next: SalahItem?
  let day: [SalahItem]      // the five prayers of the next prayer's day
  let location: String?
  let isTomorrow: Bool
  var prayed: Set<String> = []  // prayer keys checked off for `day`
}

func entry(at date: Date, payload: SalahPayload?) -> SalahEntry {
  guard let p = payload, let next = p.items.first(where: { $0.date > date }) else {
    return SalahEntry(date: date, next: nil, day: [], location: payload?.loc, isTomorrow: false)
  }
  let day = p.items.filter { $0.d == next.d }
  let tomorrow = !Calendar.current.isDate(next.date, inSameDayAs: date)
  let prayed = Set(p.done?[next.d] ?? [])
  return SalahEntry(date: date, next: next, day: day, location: p.loc, isTomorrow: tomorrow, prayed: prayed)
}

// MARK: - Timeline

struct SalahProvider: TimelineProvider {
  func placeholder(in context: Context) -> SalahEntry {
    let now = Date()
    let names = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"]
    let day = names.enumerated().map { i, n in
      SalahItem(d: "", k: n.lowercased(), n: n, t: now.addingTimeInterval(Double(i + 1) * 3 * 3600).timeIntervalSince1970)
    }
    return SalahEntry(date: now, next: day[1], day: day, location: "Houston, TX", isTomorrow: false, prayed: ["fajr"])
  }

  func getSnapshot(in context: Context, completion: @escaping (SalahEntry) -> Void) {
    let payload = loadPayload()
    completion(payload?.items.isEmpty == false ? entry(at: Date(), payload: payload) : placeholder(in: context))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<SalahEntry>) -> Void) {
    let now = Date()
    let payload = loadPayload()
    var entries = [entry(at: now, payload: payload)]
    // One entry at the start of each upcoming prayer (about 5 days' worth).
    // When they run out WidgetKit asks again and we read the next stretch.
    let upcoming = (payload?.items ?? []).filter { $0.date > now }.prefix(25)
    for item in upcoming {
      entries.append(entry(at: item.date, payload: payload))
    }
    let policy: TimelineReloadPolicy = upcoming.isEmpty
      ? .after(now.addingTimeInterval(6 * 3600))
      : .atEnd
    completion(Timeline(entries: entries, policy: policy))
  }
}

// MARK: - Brand

extension Color {
  init(hex: UInt32) {
    self.init(
      red: Double((hex >> 16) & 0xFF) / 255,
      green: Double((hex >> 8) & 0xFF) / 255,
      blue: Double(hex & 0xFF) / 255
    )
  }
  static let siqaNavy = Color(hex: 0x0A0F1C)
  static let siqaSurface = Color(hex: 0x141C30)
  static let siqaGold = Color(hex: 0xD4AC73)
  static let siqaText = Color(hex: 0xEDF1F7)
  static let siqaText2 = Color(hex: 0x9FACC4)
}

// MARK: - Views

struct EmptyState: View {
  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text("ص").font(.system(size: 22, weight: .bold)).foregroundStyle(Color.siqaGold)
      Text("Open Siqa to set your prayer location")
        .font(.system(size: 13, weight: .medium))
        .foregroundStyle(Color.siqaText2)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
  }
}

struct NextPrayerBlock: View {
  let entry: SalahEntry
  let next: SalahItem

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      HStack(spacing: 4) {
        Text("ص").font(.system(size: 13, weight: .bold)).foregroundStyle(Color.siqaGold)
        Text(entry.isTomorrow ? "TOMORROW" : "NEXT")
          .font(.system(size: 10, weight: .semibold))
          .kerning(0.8)
          .foregroundStyle(Color.siqaText2)
      }
      Spacer(minLength: 0)
      Text(next.n)
        .font(.system(size: 24, weight: .bold))
        .foregroundStyle(Color.siqaText)
        .minimumScaleFactor(0.7)
        .lineLimit(1)
      Text(next.date, style: .time)
        .font(.system(size: 15, weight: .semibold))
        .foregroundStyle(Color.siqaGold)
      Text(next.date, style: .timer)
        .font(.system(size: 13, weight: .medium).monospacedDigit())
        .foregroundStyle(Color.siqaText2)
        .lineLimit(1)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
  }
}

struct DayList: View {
  let entry: SalahEntry

  var body: some View {
    VStack(spacing: 3) {
      ForEach(entry.day, id: \.self) { item in
        let isNext = item == entry.next
        let isPrayed = entry.prayed.contains(item.k)
        HStack(spacing: 5) {
          Image(systemName: isPrayed ? "checkmark.circle.fill" : "circle")
            .font(.system(size: 11, weight: .semibold))
            .foregroundStyle(isNext ? Color.siqaNavy : (isPrayed ? Color.siqaGold : Color.siqaText2.opacity(0.5)))
          Text(item.n)
            .font(.system(size: 13, weight: isNext ? .bold : .medium))
          Spacer(minLength: 4)
          Text(item.date, style: .time)
            .font(.system(size: 13, weight: isNext ? .bold : .regular).monospacedDigit())
        }
        .foregroundStyle(isNext ? Color.siqaNavy : (item.date < entry.date ? Color.siqaText2 : Color.siqaText))
        .padding(.horizontal, 8)
        .padding(.vertical, 3)
        .background(
          RoundedRectangle(cornerRadius: 6).fill(isNext ? Color.siqaGold : Color.clear)
        )
      }
    }
  }
}

struct SalahWidgetView: View {
  @Environment(\.widgetFamily) var family
  let entry: SalahEntry

  var body: some View {
    Group {
      switch family {
      case .accessoryInline:
        if let next = entry.next {
          Text("\(next.n) \(next.date.formatted(date: .omitted, time: .shortened))")
        } else {
          Text("Open Siqa for salah times")
        }

      case .accessoryRectangular:
        if let next = entry.next {
          VStack(alignment: .leading, spacing: 1) {
            Text("\(next.n) · \(next.date.formatted(date: .omitted, time: .shortened))")
              .font(.headline)
              .widgetAccentable()
            Text(next.date, style: .timer)
              .font(.body.monospacedDigit())
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        } else {
          Text("Open Siqa to set your prayer location").font(.caption)
        }

      case .accessoryCircular:
        if let next = entry.next {
          VStack(spacing: 0) {
            Text(String(next.n.prefix(3))).font(.system(size: 12, weight: .bold))
            Text(next.date, style: .time).font(.system(size: 10)).minimumScaleFactor(0.6)
          }
        } else {
          Text("ص").font(.title3)
        }

      case .systemMedium:
        if let next = entry.next {
          HStack(spacing: 14) {
            NextPrayerBlock(entry: entry, next: next)
            DayList(entry: entry).frame(maxWidth: .infinity)
          }
        } else {
          EmptyState()
        }

      default:
        if let next = entry.next {
          NextPrayerBlock(entry: entry, next: next)
        } else {
          EmptyState()
        }
      }
    }
    .containerBackground(for: .widget) { Color.siqaNavy }
    .widgetURL(URL(string: "siqa://prayer"))
  }
}

// MARK: - Widget

struct SalahWidget: Widget {
  let kind = "SalahWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: SalahProvider()) { entry in
      SalahWidgetView(entry: entry)
    }
    .configurationDisplayName("Salah times")
    .description("The next prayer, a live countdown, and today's times.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline, .accessoryCircular])
  }
}

@main
struct SiqaWidgets: WidgetBundle {
  var body: some Widget {
    SalahWidget()
  }
}
