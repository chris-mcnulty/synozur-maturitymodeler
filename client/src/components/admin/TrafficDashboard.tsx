import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell } from "recharts";
import { Download, Globe, Monitor, Smartphone, Tablet, RefreshCw, Eye, Home, UserRound, Activity, AlertCircle } from "lucide-react";
import { ACTIVITY_LABELS, TRAFFIC_PAGE_LABELS } from "@shared/traffic";

interface TrafficData {
  totalVisits: number;
  pageBreakdown: Record<string, number>;
  topCountries: [string, number][];
  deviceBreakdown: Record<string, number>;
  topBrowsers: [string, number][];
  timeSeries: { date: string; count: number }[];
  filterOptions: { countries: string[]; browsers: string[]; pages?: string[] };
  visits: Array<{
    id: string;
    page: string;
    visitedAt: string;
    country: string | null;
    deviceType: string | null;
    browser: string | null;
    browserVersion: string | null;
    os: string | null;
    referrer: string | null;
  }>;
}

interface ActivityData {
  totalEvents: number;
  byEvent: Array<{ event: string; count: number; source: "record" | "browser" }>;
  byResource: Array<{ resourceType: string; resourceId: string; resourceName?: string; count: number; byEvent?: Record<string, number> }>;
  timeSeries: Array<{ date: string; count: number }>;
  notes: string[];
}

const COLORS = ["#810FFB", "#E60CB3", "#3B82F6", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899"];
const deviceIcons: Record<string, typeof Monitor> = { desktop: Monitor, mobile: Smartphone, tablet: Tablet };
const fallbackPageLabels: Record<string, string> = { homepage: "Homepage", signup: "Sign up", login: "Login" };
const labelPage = (page: string) => TRAFFIC_PAGE_LABELS[page] || fallbackPageLabels[page] || page;
const labelActivity = (event: string) => ACTIVITY_LABELS[event] || event;
const numberFormat = new Intl.NumberFormat();

export function TrafficDashboard() {
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().split("T")[0];
  });
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().split("T")[0]);
  const [pageFilter, setPageFilter] = useState("all");
  const [countryFilter, setCountryFilter] = useState("all");
  const [deviceFilter, setDeviceFilter] = useState("all");
  const [browserFilter, setBrowserFilter] = useState("all");

  const buildQueryString = () => {
    const params = new URLSearchParams();
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    if (pageFilter !== "all") params.set("page", pageFilter);
    if (countryFilter !== "all") params.set("country", countryFilter);
    if (deviceFilter !== "all") params.set("deviceType", deviceFilter);
    if (browserFilter !== "all") params.set("browser", browserFilter);
    return params.toString();
  };
  const dateParams = new URLSearchParams();
  if (dateFrom) dateParams.set("dateFrom", dateFrom);
  if (dateTo) dateParams.set("dateTo", dateTo);

  const trafficQuery = useQuery<TrafficData>({
    queryKey: ["/api/traffic", dateFrom, dateTo, pageFilter, countryFilter, deviceFilter, browserFilter],
    queryFn: async () => {
      const res = await fetch(`/api/traffic?${buildQueryString()}`);
      if (!res.ok) throw new Error("Could not load visit data.");
      return res.json();
    },
  });
  const activityQuery = useQuery<ActivityData>({
    queryKey: ["/api/traffic/activity", dateFrom, dateTo],
    queryFn: async () => {
      const res = await fetch(`/api/traffic/activity?${dateParams.toString()}`);
      if (!res.ok) throw new Error("Could not load activity data.");
      return res.json();
    },
  });
  const data = trafficQuery.data;
  const activity = activityQuery.data;

  const handleExport = () => { window.location.href = `/api/traffic/export?${buildQueryString()}`; };
  const resetFilters = () => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    setDateFrom(d.toISOString().split("T")[0]);
    setDateTo(new Date().toISOString().split("T")[0]);
    setPageFilter("all");
    setCountryFilter("all");
    setDeviceFilter("all");
    setBrowserFilter("all");
  };
  const refreshAll = () => {
    void trafficQuery.refetch();
    void activityQuery.refetch();
  };
  const deviceData = data?.deviceBreakdown ? Object.entries(data.deviceBreakdown).map(([name, value]) => ({ name, value })) : [];
  const browserData = data?.topBrowsers ? data.topBrowsers.map(([name, value]) => ({ name, value })) : [];
  const pageData = data?.pageBreakdown
    ? Object.entries(data.pageBreakdown).map(([name, value]) => ({ name: labelPage(name), value }))
    : [];
  const pageOptions = data?.filterOptions?.pages?.length
    ? data.filterOptions.pages
    : Object.keys(TRAFFIC_PAGE_LABELS);

  if (trafficQuery.isLoading) {
    return <div className="space-y-6" aria-label="Loading traffic dashboard">
      <div className="h-10 w-64 animate-pulse rounded bg-muted" />
      <div className="h-28 animate-pulse rounded-lg bg-muted" />
      <div className="grid gap-4 md:grid-cols-4"><div className="h-28 animate-pulse rounded-lg bg-muted" /><div className="h-28 animate-pulse rounded-lg bg-muted" /><div className="h-28 animate-pulse rounded-lg bg-muted" /><div className="h-28 animate-pulse rounded-lg bg-muted" /></div>
      <div className="h-72 animate-pulse rounded-lg bg-muted" />
    </div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Traffic analytics</h2>
          <p className="text-muted-foreground">Visits show page views; activity shows recorded accomplishments.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={refreshAll} data-testid="button-refresh-traffic">
            <RefreshCw className="mr-2 h-4 w-4" /> Refresh
          </Button>
          <Button onClick={handleExport} data-testid="button-export-traffic">
            <Download className="mr-2 h-4 w-4" /> Export CSV
          </Button>
        </div>
      </div>

      {trafficQuery.isError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm">
        <span className="flex items-center gap-2"><AlertCircle className="h-4 w-4 text-destructive" /> Visit data is unavailable. {trafficQuery.error instanceof Error ? trafficQuery.error.message : "Try again."}</span>
        <Button size="sm" variant="outline" onClick={() => void trafficQuery.refetch()}>Retry visits</Button>
      </div>}

      <Card>
        <CardHeader><CardTitle className="text-lg">Visit filters</CardTitle><CardDescription>Dates apply to both visits and activity. Page, country, device, and browser filters apply to visits only.</CardDescription></CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
            <div className="space-y-2"><Label>From date</Label><Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} data-testid="input-date-from" /></div>
            <div className="space-y-2"><Label>To date</Label><Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} data-testid="input-date-to" /></div>
            <div className="space-y-2"><Label>Page</Label><Select value={pageFilter} onValueChange={setPageFilter}><SelectTrigger data-testid="select-page-filter"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All pages</SelectItem>{pageOptions.map((page) => <SelectItem key={page} value={page}>{labelPage(page)}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2"><Label>Country</Label><Select value={countryFilter} onValueChange={setCountryFilter}><SelectTrigger data-testid="select-country-filter"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All countries</SelectItem>{data?.filterOptions?.countries?.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2"><Label>Device</Label><Select value={deviceFilter} onValueChange={setDeviceFilter}><SelectTrigger data-testid="select-device-filter"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All devices</SelectItem><SelectItem value="desktop">Desktop</SelectItem><SelectItem value="mobile">Mobile</SelectItem><SelectItem value="tablet">Tablet</SelectItem></SelectContent></Select></div>
            <div className="space-y-2"><Label>Browser</Label><Select value={browserFilter} onValueChange={setBrowserFilter}><SelectTrigger data-testid="select-browser-filter"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All browsers</SelectItem>{data?.filterOptions?.browsers?.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}</SelectContent></Select></div>
          </div>
          <Button variant="ghost" size="sm" onClick={resetFilters} className="mt-4" data-testid="button-reset-filters">Reset filters</Button>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 gap-2 pb-2"><CardTitle className="text-sm font-medium">Page views</CardTitle><Eye className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold" data-testid="text-total-visits">{numberFormat.format(data?.totalVisits ?? 0)}</div><p className="mt-1 text-xs text-muted-foreground">Total page views, not unique people.</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 gap-2 pb-2"><CardTitle className="text-sm font-medium">Homepage visits</CardTitle><Home className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold" data-testid="text-homepage-visits">{numberFormat.format(data?.pageBreakdown?.homepage ?? 0)}</div></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 gap-2 pb-2"><CardTitle className="text-sm font-medium">Auth page visits</CardTitle><UserRound className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold" data-testid="text-signup-visits">{numberFormat.format((data?.pageBreakdown?.signup ?? 0) + (data?.pageBreakdown?.login ?? 0))}</div><p className="mt-1 text-xs text-muted-foreground">Historical “signup” counts are auth page visits, not registrations.</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 gap-2 pb-2"><CardTitle className="text-sm font-medium">Countries</CardTitle><Globe className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold" data-testid="text-unique-countries">{data?.filterOptions.countries.length ?? 0}</div><p className="mt-1 text-xs text-muted-foreground">Countries represented in these visits.</p></CardContent></Card>
      </div>

      <section aria-labelledby="activity-heading" className="space-y-4">
        <div><h3 id="activity-heading" className="text-xl font-semibold">Assessment, training & interactive activity</h3><p className="mt-1 text-sm text-muted-foreground">Recorded actions and resource-level counts for the selected dates. These are not unique users or funnel conversion rates.</p></div>
        {activityQuery.isError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <span className="flex items-center gap-2"><AlertCircle className="h-4 w-4 text-destructive" /> Activity data is unavailable. {activityQuery.error instanceof Error ? activityQuery.error.message : "Try again."}</span>
          <Button size="sm" variant="outline" onClick={() => void activityQuery.refetch()}>Retry activity</Button>
        </div>}
        {activityQuery.isLoading ? <div className="grid gap-4 md:grid-cols-3"><div className="h-28 animate-pulse rounded-lg bg-muted" /><div className="h-28 animate-pulse rounded-lg bg-muted" /><div className="h-28 animate-pulse rounded-lg bg-muted" /></div> : activity && !activityQuery.isError ? <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Recorded events</CardTitle><Activity className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{numberFormat.format(activity.totalEvents)}</div><p className="mt-1 text-xs text-muted-foreground">Events in the selected date range.</p></CardContent></Card>
            <Card><CardHeader><CardTitle className="text-sm font-medium">Activity sources</CardTitle><CardDescription>Persisted records and newly tracked actions</CardDescription></CardHeader><CardContent className="flex flex-wrap gap-2"><Badge variant="secondary">Record · {numberFormat.format(activity.byEvent.filter((item) => item.source === "record").reduce((sum, item) => sum + item.count, 0))}</Badge><Badge variant="outline">Browser · {numberFormat.format(activity.byEvent.filter((item) => item.source === "browser").reduce((sum, item) => sum + item.count, 0))}</Badge></CardContent></Card>
          </div>
          {activity.notes?.length > 0 && <div className="rounded-md border bg-muted/30 px-4 py-3 text-sm text-muted-foreground"><p className="font-medium text-foreground">Data notes</p><ul className="mt-1 list-inside list-disc space-y-1">{activity.notes.map((note, i) => <li key={`${i}-${note}`}>{note}</li>)}</ul></div>}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card><CardHeader><CardTitle>Activity by action</CardTitle><CardDescription>Counts split by data source; source indicates how the action was captured.</CardDescription></CardHeader><CardContent>
              {activity.byEvent.length ? <div className="space-y-2">{activity.byEvent.map((item, i) => <div key={`${item.event}-${item.source}-${i}`} className="flex items-center justify-between gap-3 border-b pb-2 last:border-0"><span className="min-w-0 truncate">{labelActivity(item.event)}</span><div className="flex shrink-0 items-center gap-2"><Badge variant="outline">{item.source}</Badge><Badge variant="secondary">{numberFormat.format(item.count)}</Badge></div></div>)}</div> : <p className="py-4 text-center text-sm text-muted-foreground">No activity recorded for these dates.</p>}
            </CardContent></Card>
            <Card><CardHeader><CardTitle>Activity by resource</CardTitle><CardDescription>Actions by assessment model, course, or interactive. Totals combine different action types.</CardDescription></CardHeader><CardContent>
              {activity.byResource.length ? <div className="max-h-80 space-y-3 overflow-auto">{activity.byResource.map((item) => (
                <div key={`${item.resourceType}-${item.resourceId}`} className="border-b pb-3 last:border-0">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0"><Badge variant="outline" className="mr-2">{item.resourceType}</Badge><span className="break-words text-sm font-medium">{item.resourceName || item.resourceId}</span></div>
                    <Badge variant="secondary" className="shrink-0">{numberFormat.format(item.count)} actions</Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    {Object.entries(item.byEvent ?? {}).map(([event, count]) => <span key={event}>{labelActivity(event)}: <strong className="text-foreground">{numberFormat.format(count)}</strong></span>)}
                  </div>
                </div>
              ))}</div> : <p className="py-4 text-center text-sm text-muted-foreground">No resource-level activity recorded for these dates.</p>}
            </CardContent></Card>
          </div>
          <Card><CardHeader><CardTitle>Activity by day</CardTitle><CardDescription>Daily event counts for the selected date range</CardDescription></CardHeader><CardContent>
            {activity.timeSeries.length ? <div className="grid max-h-56 grid-cols-2 gap-x-8 gap-y-2 overflow-auto sm:grid-cols-3 lg:grid-cols-5">{activity.timeSeries.map((day) => <div key={day.date} className="flex items-center justify-between gap-3 border-b py-1 text-sm"><span className="text-muted-foreground">{new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span><span className="font-medium tabular-nums">{numberFormat.format(day.count)}</span></div>)}</div> : <p className="py-4 text-center text-sm text-muted-foreground">No daily activity recorded for these dates.</p>}
          </CardContent></Card>
        </> : !activityQuery.isError && <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">No activity data is available for these dates.</CardContent></Card>}
        <p className="text-xs text-muted-foreground">Dates apply to activity and visits. Page, device, country, and browser filters above affect visits only. “Record” means an existing persisted record in this date range; “Browser” means a newly tracked action.</p>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card><CardHeader><CardTitle>Visits over time</CardTitle><CardDescription>Daily page-view count for the selected period</CardDescription></CardHeader><CardContent className="h-[300px]">
          {data?.timeSeries?.length ? <ResponsiveContainer width="100%" height="100%"><LineChart data={data.timeSeries}><CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" /><XAxis dataKey="date" tickFormatter={(v) => new Date(v).toLocaleDateString(undefined, { month: "short", day: "numeric" })} stroke="hsl(var(--muted-foreground))" /><YAxis stroke="hsl(var(--muted-foreground))" /><Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px" }} labelFormatter={(v) => new Date(v).toLocaleDateString()} /><Line type="monotone" dataKey="count" stroke="#810FFB" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer> : <div className="flex h-full items-center justify-center text-muted-foreground">No visit data for this period.</div>}
        </CardContent></Card>
        <Card><CardHeader><CardTitle>Device distribution</CardTitle><CardDescription>Visit page views by device type</CardDescription></CardHeader><CardContent className="h-[300px]">
          {deviceData.length ? <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={deviceData} cx="50%" cy="50%" labelLine={false} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} outerRadius={100} dataKey="value">{deviceData.map((_, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer> : <div className="flex h-full items-center justify-center text-muted-foreground">No device data available.</div>}
        </CardContent></Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card><CardHeader><CardTitle>Top countries</CardTitle><CardDescription>Visitor distribution by country</CardDescription></CardHeader><CardContent>
          {data?.topCountries?.length ? <div className="space-y-2">{data.topCountries.map(([country, count], i) => <div key={country} className="flex items-center justify-between"><div className="flex items-center gap-2"><span className="w-5 text-sm text-muted-foreground">{i + 1}.</span><span>{country}</span></div><Badge variant="secondary">{numberFormat.format(count)}</Badge></div>)}</div> : <div className="py-4 text-center text-muted-foreground">No country data available.</div>}
        </CardContent></Card>
        <Card><CardHeader><CardTitle>Top browsers</CardTitle><CardDescription>Visitor distribution by browser</CardDescription></CardHeader><CardContent className="h-[300px]">
          {browserData.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={browserData} layout="vertical"><CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" /><XAxis type="number" stroke="hsl(var(--muted-foreground))" /><YAxis dataKey="name" type="category" width={80} stroke="hsl(var(--muted-foreground))" /><Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px" }} /><Bar dataKey="value" fill="#E60CB3" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer> : <div className="flex h-full items-center justify-center text-muted-foreground">No browser data available.</div>}
        </CardContent></Card>
      </div>

      <Card><CardHeader><CardTitle>Page breakdown</CardTitle><CardDescription>Page-view counts by page; repeated views are counted.</CardDescription></CardHeader><CardContent>
        {pageData.length ? <div className="flex flex-wrap gap-2">{pageData.map(({ name, value }) => <Badge key={name} variant="secondary" className="px-3 py-1">{name} · {numberFormat.format(value)}</Badge>)}</div> : <p className="text-sm text-muted-foreground">No page breakdown for this period.</p>}
      </CardContent></Card>

      <Card><CardHeader><CardTitle>Recent visits</CardTitle><CardDescription>Last 100 page views matching the current visit filters</CardDescription></CardHeader><CardContent>
        <Table className="sticky-first-col"><TableHeader><TableRow><TableHead>Date &amp; time</TableHead><TableHead>Page</TableHead><TableHead>Country</TableHead><TableHead>Device</TableHead><TableHead>Browser</TableHead><TableHead>OS</TableHead></TableRow></TableHeader>
          <TableBody>{data?.visits?.length ? data.visits.map((visit) => {
            const DeviceIcon = deviceIcons[visit.deviceType || "desktop"] || Monitor;
            return <TableRow key={visit.id} data-testid={`row-visit-${visit.id}`}><TableCell>{new Date(visit.visitedAt).toLocaleString("en-US", { timeZone: "America/Los_Angeles", dateStyle: "short", timeStyle: "medium" })}</TableCell><TableCell><Badge variant="outline">{labelPage(visit.page)}</Badge></TableCell><TableCell>{visit.country || "-"}</TableCell><TableCell><div className="flex items-center gap-1"><DeviceIcon className="h-4 w-4" /><span className="capitalize">{visit.deviceType || "-"}</span></div></TableCell><TableCell>{visit.browser ? `${visit.browser} ${visit.browserVersion || ""}` : "-"}</TableCell><TableCell>{visit.os || "-"}</TableCell></TableRow>;
          }) : <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">No visits recorded for these filters.</TableCell></TableRow>}</TableBody>
        </Table>
      </CardContent></Card>
    </div>
  );
}
