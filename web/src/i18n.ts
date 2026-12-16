export type Lang = 'en' | 'te'
const en = {
  tagline: 'Full fare, zero cut', phone: 'Mobile number', sendOtp: 'Send OTP', otp: 'Enter OTP', verify: 'Verify and continue', demoOtp: 'Demo mode: the OTP is',
  yourName: 'Your name', continue: 'Continue', where: 'Where to?', pickOnMap: 'Pick on map', rideOptions: 'Choose a ride', from: 'from', min: 'min', noDrivers: 'No drivers nearby',
  book: 'Book', bookThis: 'Book this driver', youPay: 'You pay', driverKeeps: 'Driver keeps', noSurge: 'No surge. No commission.',
  finding: 'Waiting for the driver to accept', onTheWay: 'is on the way', arrived: 'has arrived', started: 'Trip in progress', done: 'Trip complete', cancelled: 'Trip cancelled',
  rideOtp: 'Ride OTP', shareOtp: 'Tell this to the driver when you get in', cancel: 'Cancel ride', rateDriver: 'Rate your driver', paidDriver: 'went straight to the driver',
  home: 'Home', market: 'Market', rides: 'Rides', jobs: 'Jobs', profile: 'Profile', earn: 'Earnings', offer: 'Offer', request: 'Request',
  goOnline: 'Go online', online: 'You are online', offline: 'You are offline', incoming: 'Ride requests', accept: 'Accept', reject: 'Decline', imHere: 'I have arrived', startTrip: 'Start trip', completeTrip: 'Complete trip', riderOtp: "Ask the rider for the 4-digit OTP",
  today: 'Today', week: 'This week', commission: 'Commission paid', becomeDriver: 'Earn as a driver', myRate: 'My rate card', perKm: 'Price per km', minFare: 'Minimum fare', save: 'Save', logout: 'Log out', language: 'Language',
  chat: 'Chat', offers: 'Offers', requests: 'Requests', noPosts: 'Nothing posted yet', post: 'Post', empty: 'No rides yet', switchTo: 'Switch to', rider: 'Rider', driver: 'Driver',
}
const te: typeof en = {
  tagline: 'పూర్తి ఛార్జీ, కమీషన్ లేదు', phone: 'మొబైల్ నంబర్', sendOtp: 'OTP పంపండి', otp: 'OTP నమోదు చేయండి', verify: 'ధృవీకరించి కొనసాగండి', demoOtp: 'డెమో మోడ్: OTP',
  yourName: 'మీ పేరు', continue: 'కొనసాగండి', where: 'ఎక్కడికి?', pickOnMap: 'మ్యాప్‌లో ఎంచుకోండి', rideOptions: 'వాహనం ఎంచుకోండి', from: 'నుండి', min: 'నిమి', noDrivers: 'దగ్గరలో డ్రైవర్లు లేరు',
  book: 'బుక్', bookThis: 'ఈ డ్రైవర్‌ను బుక్ చేయండి', youPay: 'మీరు చెల్లించేది', driverKeeps: 'డ్రైవర్‌కు', noSurge: 'సర్జ్ లేదు. కమీషన్ లేదు.',
  finding: 'డ్రైవర్ అంగీకరించే వరకు వేచి ఉండండి', onTheWay: 'వస్తున్నారు', arrived: 'చేరుకున్నారు', started: 'ప్రయాణం జరుగుతోంది', done: 'ప్రయాణం పూర్తి', cancelled: 'ప్రయాణం రద్దు అయింది',
  rideOtp: 'రైడ్ OTP', shareOtp: 'ఎక్కిన తర్వాత డ్రైవర్‌కు ఇది చెప్పండి', cancel: 'రైడ్ రద్దు చేయండి', rateDriver: 'డ్రైవర్‌ను రేట్ చేయండి', paidDriver: 'నేరుగా డ్రైవర్‌కు వెళ్లింది',
  home: 'హోమ్', market: 'మార్కెట్', rides: 'రైడ్లు', jobs: 'జాబ్స్', profile: 'ప్రొఫైల్', earn: 'సంపాదన', offer: 'ఆఫర్', request: 'రిక్వెస్ట్',
  goOnline: 'ఆన్‌లైన్ వెళ్లండి', online: 'మీరు ఆన్‌లైన్‌లో ఉన్నారు', offline: 'మీరు ఆఫ్‌లైన్‌లో ఉన్నారు', incoming: 'రైడ్ అభ్యర్థనలు', accept: 'అంగీకరించు', reject: 'తిరస్కరించు', imHere: 'నేను చేరుకున్నాను', startTrip: 'ప్రయాణం ప్రారంభించు', completeTrip: 'ప్రయాణం పూర్తి', riderOtp: 'రైడర్ నుండి 4 అంకెల OTP అడగండి',
  today: 'ఈ రోజు', week: 'ఈ వారం', commission: 'చెల్లించిన కమీషన్', becomeDriver: 'డ్రైవర్‌గా సంపాదించండి', myRate: 'నా రేటు కార్డు', perKm: 'కి.మీ.కు ధర', minFare: 'కనీస ఛార్జీ', save: 'సేవ్', logout: 'లాగ్ అవుట్', language: 'భాష',
  chat: 'చాట్', offers: 'ఆఫర్లు', requests: 'అభ్యర్థనలు', noPosts: 'ఇంకా ఏమీ లేదు', post: 'పోస్ట్', empty: 'ఇంకా రైడ్లు లేవు', switchTo: 'మారండి', rider: 'రైడర్', driver: 'డ్రైవర్',
}
export const dict = { en, te }
export type Key = keyof typeof en
