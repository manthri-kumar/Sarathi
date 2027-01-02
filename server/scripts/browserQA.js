"use strict";
// Manual local QA. Build the client with REACT_APP_API_URL=/ and BUILD_PATH=../server/build/chat-e2e.
// Uses a fresh loopback database. No database URI, signing secret or mail credentials from .env.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { spawn } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const { once } = require("node:events");
const { setTimeout: delay } = require("node:timers/promises");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const express = require("express");
const { chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core");
const live = process.argv.includes("--live");
const pass = process.argv.includes("--before") ? "before" : live ? "provider" : "after";
const out = process.env.SARATHI_QA_OUT || path.resolve(__dirname,"../../docs/product-audit/browser",pass);
const build = process.env.SARATHI_QA_BUILD || path.resolve(__dirname,"../build/chat-e2e");
const random = () => randomBytes(32).toString("hex");
const bind = async server => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
};
const widths = [320,375,390,768,1024,1280,1440,1920];
const size = width => ({ width, height: width < 768 ? 812 : 900 });
const evidence = { mode: pass, checks: [], responses: [], layouts: [], errors: [] };
function check(name) { evidence.checks.push(name); console.log("PASS", name); }
let stage = "setup";
async function run() {
  fs.mkdirSync(out,{recursive:true});
  assert(fs.existsSync(path.join(build,"index.html")));
  const app = express();
  const server = require("node:http").createServer(app);
  const base = "http://127.0.0.1:" + await bind(server);
  let browser, mongo, db, cancelled = false, streams = 0;
  try {
    const bin = process.env.MONGOD_PATH || path.join(os.homedir(),".cache/mongodb-binaries/mongod-x64-win32-7.0.14.exe");
    assert(fs.existsSync(bin), "Set MONGOD_PATH");
    const temp = net.createServer();
    const port = await bind(temp);
    await new Promise(resolve => temp.close(resolve));
    db = fs.mkdtempSync(path.join(os.tmpdir(),"sarathi-qa-"));
    mongo = spawn(bin,["--dbpath",db,"--port",String(port),"--bind_ip","127.0.0.1","--quiet"],{windowsHide:true,stdio:"ignore"});
    mongo.on("error", err => console.log("mongod",err.code));
    await mongoose.connect("mongodb://127.0.0.1:" + port + "/sarathi_qa", {serverSelectionTimeoutMS:15000});
    process.env.JWT_SECRET = random();
    process.env.OTP_HASH_SECRET = random();
    process.env.NODE_ENV = "test";
    process.env.GROQ_LOG = "off";
    process.env.GROQ_BASE_URL = live ? "https://api.groq.com" : base;
    process.env.GROQ_API_KEY = live ? require("dotenv").parse(fs.readFileSync(path.join(__dirname,"../.env"))).GROQ_API_KEY : random();
    const mailbox = new Map();
    require("../services/mailer").sendOtpEmail = async (to,otp) => mailbox.set(to,String(otp));
    app.use(express.json({limit:"250kb"}));
    app.use(require("../services/productSignals").recordOutcome);
    app.use("/api/feedback",require("../routes/feedback"));
    if (!live) app.post("/openai/v1/chat/completions", (req,res) => {
      if (!req.body.stream) return res.json({choices:[{message:{content:"{}"}}]});
      streams++;
      res.set("Content-Type","text/event-stream");
      const write = (content, finish_reason = null) => res.write("data: " + JSON.stringify({choices:[{delta:{content},finish_reason}]}) + "\n\n");
      write("Pack a waterproof bag.\n");
      if (streams === 1) {
        res.on("close",() => { cancelled = !res.writableEnded; });
        return;
      }
      write("Keep dry clothes separate.\n");
      write("", "stop");
      res.end("data: [DONE]\n\n");
    });
    for (const [prefix,route] of Object.entries({auth:"authRoutes",chat:"chat",trips:"triproutes",saved:"savedRoutes",
      pricing:"pricing","trip-planner":"tripPlanner","day-planner":"dayPlannerRoutes",itinerary:"itineraryRoutes",
      temples:"templeRoutes",places:"placesRoutes",recommendations:"recommendationRoutes"})) {
      app.use("/api/"+prefix,require("../routes/"+route));
    }
    app.use("/api", (req,res) => res.sendStatus(404));
    app.use(express.static(build));
    app.use((req,res) => res.sendFile(path.join(build,"index.html")));
    const api = async (token,route,method="GET",body,expected=200) => {
      const response = await fetch(base+"/api/"+route,{method,headers:{"Content-Type":"application/json",...(token && {Authorization:"Bearer "+token})},body: JSON.stringify(body)});
      assert.equal(response.status,expected,route.split("/").slice(0,2).join("/")+" HTTP "+response.status);
      return response.json();
    };
    const register = async name => {
      const email = name.toLowerCase()+"@example.test";
      const password = "A!7a"+random();
      await api(null,"auth/send-otp","POST",{username:name,email,password});
      await api(null,"auth/verify-otp","POST",{email,otp:mailbox.get(email)},201);
      return {email,password};
    };
    stage = "registration";
    const user = await register("Traveler");
    const other = await register("Reader");
    const b = (await api(null,"auth/login","POST",other)).token;
    assert(b);
    check("Two OTP registrations with in-memory delivery");
    stage = "browser login";
    browser = await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe"});
    const context = await browser.newContext({viewport:size(1280),locale:"en-IN",permissions:["clipboard-write","clipboard-read"],serviceWorkers:"block"});
    await context.route("**/*", route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    const page = await context.newPage();
    // Observe the browser's own NDJSON reader. DevTools can discard a
    // streamed response after the application releases its reader.
    await page.addInitScript(() => {
      const original = window.fetch.bind(window);
      window.fetch = async (...args) => {
        const response = await original(...args);
        if (new URL(response.url).pathname === "/api/chat") {
          window.chatFrames = null;
          if (response.headers.get("content-type")?.includes("application/x-ndjson")) {
            const getReader = response.body.getReader.bind(response.body);
            response.body.getReader = () => {
              const reader = getReader();
              const read = reader.read.bind(reader);
              const decoder = new TextDecoder();
              let pending = "";
              const pieces = [];
              reader.read = async () => {
                const part = await read();
                pending += decoder.decode(part.value, {stream: !part.done});
                const lines = pending.split("\n");
                pending = lines.pop();
                for (const line of lines.filter(Boolean)) {
                  const event = JSON.parse(line);
                  if (event.delta) pieces.push(event.delta);
                  if (event.done) window.chatFrames = { count:pieces.length,
                    consistent: pieces.join("").trim() === event.response.reply?.trim(), id:event.response.turnId };
                }
                return part;
              };
              return reader;
            };
          }
        }
        return response;
      };
    });
    page.on("pageerror",error => evidence.errors.push({stage,name:error.name}));
    page.on("dialog",dialog => dialog.accept());
    page.setDefaultTimeout(9000);
    const btn = name => page.getByRole("button",{name,exact:typeof name === "string"});
    const shot = name => page.screenshot({path:path.join(out,name+".png")});
    async function layouts(name) {
      if (live) return;
      for (const width of widths) {
        await page.setViewportSize(size(width));
        await page.waitForTimeout(130);
        const item = await page.evaluate(() => {
          const panel = document.querySelector(".chat-panel");
          const rect = panel?.getBoundingClientRect();
          const notifications = document.querySelector(".notification-dropdown")?.getBoundingClientRect();
          return {overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),
            outside:(!!rect && (rect.left < -1 || rect.right>innerWidth+1 || rect.bottom>innerHeight+1 || rect.top < -1)) ||
              (!!notifications && (notifications.left < -1 || notifications.right > innerWidth + 1)),
            panelOverflow:panel ? panel.scrollWidth-panel.clientWidth : 0,
            blank:!document.body.innerText.trim() || !!document.querySelector(".page-wait"), missingKeys:/\b(?:dashboard|profile|common|explore|nav|auth)\.\w+\b/.test(document.body.innerText)};
        });
        evidence.layouts.push({name,width,...item});
        if (process.argv.includes("--visual") || [375,1280].includes(width)) await shot(name+"-"+width);
      }
      await page.setViewportSize(size(1280));
    }
    await page.goto(base);
    if (!live) {
      await page.locator("#signup-tab").click();
      await layouts("signup");
    }
    await page.locator("#login-tab").click();
    await layouts("login");
    await page.locator('#auth-form-panel [aria-label="Email"]').fill(user.email);
    await page.locator('#auth-form-panel [aria-label="Password"]').fill(user.password);
    await page.locator('#auth-form-panel button[type="submit"]').click();
    await page.waitForURL("**/dashboard", { timeout: 30000 });
    const a = await page.evaluate(() => localStorage.getItem("token"));
    assert(a && a !== b);
    await api(a,"auth/profile","PUT",{username:"Traveler QA"});
    assert.equal((await api(a,"auth/profile")).user.username,"Traveler QA");
    check("Browser login and profile update");
    await api(a,"feedback","POST",{area:"chat",reason:"incorrect",text:"must not be accepted"},400);
    const receipt=await api(a,"feedback","POST",{area:"history",reason:"unsupported"},201);
    const report=await require("../services/productSignals").Report.findById(receipt.reference).lean();
    assert(report && !report.userId && !report.text && report.status==="new");
    check("Report rejects free text and stores no account ID");
    const chat = async () => {
      await btn(/Chat with Sarathi/i).first().click();
      await page.locator('[aria-label="New chat"]:enabled').waitFor();
    };
    const compose = async question => {
      await page.getByLabel("Message Sarathi").fill(question);
      await btn("Send").click();
    };
    async function turn(action) {
      const started = Date.now();
      const previous = await api(a,"chat/session/me");
      const result = page.waitForResponse(r => r.url() === base+"/api/chat" && r.request().method()==="POST",{timeout:40000});
      const [response] = await Promise.all([result,action()]);
      assert(response.ok(),"Chat HTTP "+response.status());
      await btn("Stop response").waitFor({state:"hidden",timeout:35000});
      const current = await api(a,"chat/session/me");
      assert.equal(current.revision,previous.revision+1,"Turn must commit exactly once");
      const final = current.history.at(-1);
      assert(final?.turnId && final.role === "assistant","Missing final turn HTTP "+response.status());
      const frames = await page.evaluate(() => window.chatFrames);
      if (live || stage==="cancel and retry") {
        assert(frames?.count>0,"Missing browser frames");
        assert(frames.consistent,"Deltas differ from final answer");
        assert.equal(frames.id,final.turnId);
      }
      evidence.responses.push({stage,deltas:frames?.count || 0,elapsed:Date.now()-started,reply:final.content?.slice(0,420),type:final.type});
      assert.equal(await page.locator(".chat-failure").count(),0);
      return {reply:final.content};
    }
    const state = () => api(a,"chat/session/me");
    stage = "open chat";
    await chat();
    if (process.argv.includes("--workspace")) {
      await shot("chat-compact-1280");
      await btn("Expand chat").click();
      await btn("Conversation history").click();
      await page.getByLabel("Previous conversations").waitFor();
      assert(await page.getByLabel("Message Sarathi").isVisible());
      await shot("chat-expanded-1280");
      await btn("Conversation history").click();
      await btn("Return to compact chat").click();
      await page.setViewportSize(size(375));
      assert(await page.getByLabel("Message Sarathi").isVisible());
      await shot("chat-mobile-375");
      await page.setViewportSize(size(1280));
      check("Expanded desktop chat, compact drawer and mobile composer");
    }
    const pack = "Give three practical packing tips for visiting Kochi during the monsoon, one per line.";
    if (live) {
      for (const [locale,q] of [["en",pack],["hi","कोच्चि में बारिश में यात्रा के लिए क्या पैक करूँ?"],["te","వర్షంలో కొచ్చికి ప్రయాణానికి ఏమి తీసుకెళ్లాలి?"]]) {
        stage = "Groq "+locale;
        const reply = await turn(() => compose(q));
        console.log(locale,evidence.responses.at(-1).elapsed,"ms",evidence.responses.at(-1).deltas,"deltas");
        assert(({en:/[a-z]/i,hi:/[\u0900-\u097f]/,te:/[\u0c00-\u0c7f]/})[locale].test(reply.reply));
        assert(!/[₹$€]/.test(reply.reply));
        await shot("groq-"+locale);
      }
      assert(evidence.responses.some(response => response.deltas>1));
      check("Live Groq browser deltas match final replies in three languages");
      return;
    }
    stage = "cancel and retry";
    await compose(pack);
    await page.locator(".chat-streaming").waitFor();
    await btn("Stop response").click();
    await btn("Retry").waitFor();
    for (let i=0;i<40 && !cancelled;i++) await delay(50);
    assert(cancelled,"Provider connection still open");
    assert.equal((await state()).history.length,0);
    await turn(() => btn("Retry").click());
    assert.equal((await state()).history.length,2);
    await btn("Copy response").last().click();
    assert((await page.evaluate(() => navigator.clipboard.readText())).includes("waterproof"));
    check("Stop disconnects provider, no partial save, retry once, copy response");
    await api(a,"chat/reset","POST",{revision:0},409);
    assert.equal((await state()).history.length,2);
    await btn("New chat").click();
    await btn("Edit message").waitFor({state:"detached"});
    await page.setViewportSize(size(375));
    for (const [index,q] of ["Plan a seven-day trip from Kochi to Alappuzha for two people under ₹10,000","बजट ₹६,००० कर दो","మూడు రోజులకు మార్చండి","switch to train","SL","budget","2032-03-10"].entries()) {
      stage = "planning turn "+index;
      await turn(() => compose(q));
    }
    const s = await state();
    assert.equal(s.trip.destination,"Alappuzha");
    assert.equal(s.trip.source,"Kochi");
    assert.equal(s.trip.endDate,"2032-03-12");
    assert.equal(s.trip.transportDetails.klass,"Sleeper");
    assert.equal(s.trip.hotelType,"budget");
    assert.equal(s.trip.budget,6000);
    assert.equal(s.trip.days,3);
    assert.equal(s.trip.travellers,2);
    await layouts("chat");
    check("Mobile multilingual trip context");
    stage = "edit and regenerate";
    await btn("Edit message").nth(1).click();
    await page.getByLabel("Edit your message").fill("Change budget to ₹8000");
    await turn(() => btn("Save edit").click());
    const edited = await state();
    assert.equal(edited.history.length,4);
    assert.equal(edited.trip.days,7);
    assert.equal(edited.trip.budget,8000);
    await turn(() => btn("Regenerate response").last().click());
    assert.equal((await state()).history.length,4);
    await btn("Helpful").last().click();
    await page.locator('[aria-label="Helpful"][aria-pressed=true]').waitFor();
    await page.reload();
    await chat();
    await btn("Edit message").nth(1).waitFor();
    assert.equal(await btn("Edit message").count(),2);
    check("Edit restores prior context, regenerate, feedback, reload");
    stage = "archive";
    await btn("New chat").click();
    await btn("Conversation history").click();
    await btn(/^Rename /).first().click();
    await page.getByLabel("Conversation title").fill("Kerala loop");
    await page.locator(".chat-history-item").getByText("Save",{exact:true}).click();
    await btn("Kerala loop").waitFor();
    const archive = (await api(a,"chat/conversations")).conversations.find(x => x.title==="Kerala loop");
    assert.equal((await api(b,"chat/session/me")).history.length,0);
    for (const method of ["GET","PATCH","DELETE","POST"]) {
      await api(b,"chat/conversations/"+archive.id+(method==="POST"?"/resume":""),method,method==="PATCH"?{title:"changed"}:undefined,404);
    }
    await api(a,"chat/conversations/"+archive.id+"/resume","POST",{revision:0},409);
    await btn("Kerala loop").click();
    await btn("Edit message").nth(1).waitFor();
    assert.equal((await state()).trip.budget,8000);
    await btn("Conversation history").click();
    await btn(/^Delete Give/).first().waitFor();
    assert.equal(await btn("Kerala loop").count(),0);
    await btn(/^Delete Give/).first().click();
    await btn(/^Delete Give/).waitFor({state:"detached"});
    check("Archive, rename, resume, delete and ownership");
    stage = "trip and saved";
    const draft = {name:"Kerala trip",destination:"Alappuzha",travellers:2,places:[{name:"Alappuzha Beach"}],startDate:"2032-03-10",endDate:"2032-03-16",itinerary:{days:[{day:1,places:[{name:"Alappuzha Beach"}]}]}};
    draft.places = [{name:"Alappuzha Beach",placeId:"fixture-beach",lat:9.49,lng:76.32},
      {name:"Alappuzha Lighthouse",placeId:"fixture-light",lat:9.492,lng:76.321}];
    const trip = (await api(a,"trips","POST",draft,201)).trip;
    await api(b,"trips/"+trip._id,"PUT",{name:"changed"},404);
    await api(b,"trips/"+trip._id,"DELETE",undefined,404);
    await api(a,"trips/"+trip._id,"PUT",{name:"Edited trip"});
    const saved = await api(a,"saved","POST",draft,201);
    assert.equal((await api(b,"saved")).length,0);
    assert.equal((await api(a,"trips")).trips[0].name,"Edited trip");
    assert.deepEqual((await api(a,"trips")).trips[0].itinerary,draft.itinerary);
    await api(b,"saved/"+saved._id,"GET",undefined,404);
    await api(b,"saved/"+saved._id,"PUT",{...draft,templateName:"changed"},404);
    await api(b,"trips/"+trip._id,"GET",undefined,404);
    stage="resume and replan";
    await page.goto(base+"/saved");
    await page.getByRole("link",{name:"Resume draft"}).first().click();
    await page.locator(".plan-item").nth(1).waitFor();
    await btn("Move Alappuzha Lighthouse up").click();
    await page.locator(".journey-settings summary").click();
    await page.getByLabel("Starting city").fill("Kochi");
    await page.getByLabel("Outbound allowance in minutes").fill("90");
    await page.getByLabel("Return allowance in minutes").fill("100");
    await btn(/Suggest Visit Order/).click();
    await page.locator(".itin-slot").first().waitFor();
    assert.equal(await page.locator(".itin-slot").count(),2);
    await shot("itinerary-replanned");
    await btn("Update draft").click();
    await page.waitForURL("**/saved");
    const reopened = await api(a,"saved/"+saved._id);
    assert.equal(reopened.places[0].placeId,"fixture-light");
    assert.equal(reopened.itinerary.journeys[1].minutes,100);
    assert(!reopened.itinerary.pricing);
    check("Resume draft, reorder, reserve journey times, generate, update and reopen");
    stage="budget discovery";
    await page.setViewportSize(size(375));
    await page.goto(base+"/trip-planner");
    await page.locator(".budget-mode").getByText("Find destinations").click();
    for (const [key,value] of Object.entries({origin:"Visakhapatnam",days:"3",travellers:"2",budget:"6000"}))
      await page.locator("#trip-"+key).fill(value);
    await page.locator("button.generate-btn").first().click();
    await btn("Choose Araku Valley").waitFor();
    assert.equal(await page.locator(".budget-choice").count(),3);
    assert(!/within budget/i.test(await page.locator(".budget-card").innerText()));
    await page.locator(".budget-card").scrollIntoViewIfNeeded();
    await shot("budget-ideas");
    await btn("Choose Araku Valley").click();
    await btn("Plan visits").click();
    await page.getByText("Travel prices",{exact:true}).waitFor({timeout:25000});
    assert(/unverified/.test(await page.locator(".summary-costs").first().innerText()));
    check("Mobile budget discovery, choose destination, incomplete prices");
    for (const route of ["dashboard","explore","trip-planner","day-planner","itinerary","temples","temples/qa-unavailable","my-trips","saved","profile"]) {
      stage = "layout "+route;
      await page.goto(base+"/"+route);
      await page.locator(".page-wait").waitFor({state:"detached"});
      await page.waitForTimeout(450);
      assert(new URL(page.url()).pathname==="/"+route);
      await layouts(route.replace("/qa-unavailable","-detail"));
      if (route === "dashboard" && process.argv.includes("--visual")) {
        await page.getByRole("button", { name: "Open Notifications" }).filter({ visible: true }).click();
        await layouts("notifications");
      }
    }
    if (process.argv.includes("--visual")) {
      for (const [locale, headings] of Object.entries({
        te: ["బడ్జెట్ ప్రయాణ ప్రణాళిక", "ఆలయాలను అన్వేషించండి", "సేవ్ చేసిన ప్రయాణాలు"],
        hi: ["बजट यात्रा योजना", "मंदिर खोजें", "सहेजी गई यात्राएँ"],
      })) {
        await page.evaluate(value => localStorage.setItem("i18nextLng", value), locale);
        await page.setViewportSize(size(375));
        for (const [index, route] of ["trip-planner", "temples", "saved"].entries()) {
          await page.goto(base + "/" + route);
          await page.getByRole("heading", { name: headings[index], exact: true }).waitFor();
          assert.equal(await page.locator("html").getAttribute("lang"), locale);
          assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          await shot(route + "-" + locale + "-375");
        }
      }
      check("Telugu and Hindi headings and mobile widths on Budget, Temples and Saved");
    }
    if (process.argv.includes("--discovery")) {
      await page.evaluate(() => localStorage.setItem("i18nextLng", "en"));
      await page.goto(base + "/dashboard");
      await page.getByRole("heading", { name: "Places in India" }).waitFor();
      assert.equal(await page.locator("#dashboard-city").count(), 0);
      const dashboardSections = await page.locator(".main-content").evaluate(el =>
        [...el.querySelectorAll(".greeting,.qa-grid,.hero,.rp-section,.places-india,.city-picks")]
          .map(node => node.className.split(" ")[0]));
      assert(!dashboardSections.includes("city-picks"));
      assert.deepEqual(dashboardSections.filter(name => name !== "rp-section"),
        ["greeting", "qa-grid", "hero", "places-india"]);
      await page.locator(".places-india").getByRole("button", { name: "Explore" }).first().click();
      await page.getByRole("dialog").getByRole("link", { name: /official guide/i }).waitFor();
      await page.keyboard.press("Escape");
      const testSave = page.waitForResponse(response => response.url().endsWith("/api/saved") && response.request().method() === "POST");
      await page.locator(".places-india").getByRole("button", { name: "Save place" }).first().click();
      const savedDestination = await (await testSave).json();
      assert(savedDestination._id);
      await api(a, "saved/" + savedDestination._id, "DELETE");
      for (const width of [375, 1280]) {
        await page.setViewportSize(size(width));
        await page.locator(".places-india").scrollIntoViewIfNeeded();
        await shot("places-in-india-" + width);
        await page.screenshot({ path: path.join(out, "dashboard-complete-" + width + ".png"), fullPage: true });
      }
      await page.route("**/api/geocode/reverse?*", route => route.fulfill({ json: {
        status: "OK", results: [{ address_components: [{ long_name: "Hyderabad", types: ["locality"] }] }],
      } }));
      const requested = [];
      await page.route("**/api/places?*", route => {
        const params = new URL(route.request().url()).searchParams;
        const category = params.get("category");
        requested.push(category);
        if (params.get("city") === "Unavailable") return route.fulfill({ status: 502, json: {} });
        const names = { places: "Taj Mahal", restaurants: "Fixture café", hotels: "Fixture guesthouse" };
        return route.fulfill({ json: { results: [{ id: category, name: names[category], address: "Browser fixture",
          image: category === "places" ? "/destinations/taj-mahal.webp" : null, rating: 4.5, reviewCount: 50, distanceKm: 4 }] } });
      });
      await context.setGeolocation({ latitude: 17.385, longitude: 78.487 });
      await context.grantPermissions(["geolocation"]);
      await page.goto(base + "/explore");
      for (const [label, name] of [["Places", "Taj Mahal"], ["Restaurants", "Fixture café"], ["Food", "Hyderabadi biryani"], ["Hotels", "Fixture guesthouse"]]) {
        await btn(label).click();
        await page.getByRole("heading", { name, exact: true }).waitFor();
        await layouts("explore-" + label.toLowerCase());
      }
      assert.deepEqual([...new Set(requested)], ["places", "restaurants", "hotels"]);
      assert.equal(await page.getByRole("heading", { name: "Fixture café", exact: true }).count(), 0);
      // The compact Explore header keeps the city form collapsed once GPS has
      // resolved a city; expand it before exercising the provider-outage path.
      await btn("Change location").click();
      await page.locator("#explore-city").fill("Unavailable");
      await btn("Find places").click();
      await page.getByRole("alert").getByText(/place provider is unavailable/i).waitFor();
      assert.equal(await page.getByRole("heading", { name: "Fixture guesthouse", exact: true }).count(), 0);
      check("Dashboard order, curated destination save and details, automatic GPS, distinct categories and provider error");
    }
    await api(a,"trips/"+trip._id,"DELETE");
    await api(a,"saved/"+saved._id,"DELETE");
    assert.equal((await api(a,"saved")).length,0);
    assert.equal((await api(a,"trips")).trips.length,0);
    check("Trip CRUD, itinerary retained, saved drafts, second account isolation");
    stage = "recovery";
    const {email} = user;
    await api(null,"auth/forgot-password/send-otp","POST",{email});
    const {resetToken} = await api(null,"auth/forgot-password/verify-otp","POST",{email,otp:mailbox.get(email)});
    const newPassword = "A!7a"+random();
    await api(null,"auth/forgot-password/reset","POST",{resetToken,newPassword});
    await api(a,"auth/profile","GET",undefined,401);
    assert((await api(null,"auth/login","POST",{email,password:newPassword})).token);
    check("Account recovery and previous token revocation");
    const issues = evidence.layouts.filter(x => x.blank || x.outside || x.missingKeys || x.overflow || x.panelOverflow);
    console.log("layout checks",evidence.layouts.length,"issues",issues.slice(0,10), "errors",evidence.errors);
    assert.equal(issues.length+evidence.errors.length,0);
    check("Layout verification passed");
  } finally {
    fs.writeFileSync(path.join(out, evidence.checks.at(-1)?.startsWith(live ? "Live Groq" : "Layout verification") ? "results.json" : "incomplete.json"),JSON.stringify(evidence,null,2)+"\n");
    await browser?.close();
    server.closeAllConnections();
    server.close();
    await mongoose.disconnect();
    if (mongo?.pid && mongo.exitCode===null) {
      const exit = once(mongo,"exit");
      mongo.kill();
      await exit;
    }
    if (db && path.dirname(db)===path.resolve(os.tmpdir()) && /^sarathi-qa-[A-Za-z0-9]+$/.test(path.basename(db)))
      fs.rmSync(db,{recursive:true,force:true,maxRetries:3,retryDelay:250});
  }
}
run().then(() => process.exit(0)).catch(err => {
  console.error("Failed",stage,err.name,err.message.split("\n")[0].slice(0,130),err.stack?.split("\n").find(x => x.includes("browserQA.js")));
  process.exit(1);
});
