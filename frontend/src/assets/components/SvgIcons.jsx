import { Bell, ChartColumn, ChartLine, CircleHelp, CirclePlus, Coins, House, IndentDecrease, IndentIncrease, Info, KeyRound, Lock, LogIn, LogOut, Settings, Store, User } from "lucide-react";

const AboutSVG = (props) => (
    <Info size={24} {...props} />
);

const AdminGearSVG = (props) => (
    <Settings size={24} {...props} />
);

const ApiKeySVG = (props) => (
    <KeyRound size={24} {...props} />
);

const CoinsSVG = (props) => (
    <Coins size={24} {...props} />
);

const CreateSVG = (props) => (
    <CirclePlus size={24} {...props} />
);

const HomeSVG = (props) => (
    <House size={24} {...props} />
);

const LockPasswordSVG = (props) => (
    <Lock size={24} {...props} />
);

const LoginSVG = (props) => (
    <LogIn size={24} {...props} />
);

const LogoutSVG = (props) => (
    <LogOut size={24} {...props} />
);

const MarketsSVG = (props) => (
    <Store size={24} {...props} />
);

const MenuGrowSVG = (props) => (
    <IndentDecrease size={24} {...props} />
);

const MenuShrinkSVG = (props) => (
    <IndentIncrease size={24} {...props} />
);

const NotificationsSVG = (props) => (
    <Bell size={24} {...props} />
);

const PollsSVG = (props) => (
<ChartColumn size={24} {...props} />
);

const ProfileSVG = (props) => (
        <User size={24} {...props} />
    );

const StatsSVG = (props) => (
    <ChartLine size={24} {...props} />
);

const XSVG = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" {...props}><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
);

const YoutubeSVG = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" {...props}><path d="M23.498 6.186a2.994 2.994 0 0 0-2.106-2.117C19.505 3.5 12 3.5 12 3.5s-7.505 0-9.392.569A2.994 2.994 0 0 0 .502 6.186 31.6 31.6 0 0 0 0 12a31.6 31.6 0 0 0 .502 5.814 2.994 2.994 0 0 0 2.106 2.117C4.495 20.5 12 20.5 12 20.5s7.505 0 9.392-.569a2.994 2.994 0 0 0 2.106-2.117A31.6 31.6 0 0 0 24 12a31.6 31.6 0 0 0-.502-5.814ZM9.75 15.02V8.98L15.5 12Z" /></svg>
);

const TiktokSVG = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" {...props}><path d="M12.53.02C13.84 0 15.14.01 16.44 0c.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07Z" /></svg>
);

const InstagramSVG = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" {...props}><path d="M12 2.163c3.204 0 3.584.012 4.85.07 1.17.055 1.805.249 2.227.415.56.217.96.477 1.38.896.42.42.68.82.896 1.38.166.422.36 1.057.415 2.227.058 1.266.07 1.646.07 4.85s-.012 3.584-.07 4.85c-.055 1.17-.249 1.805-.415 2.227a3.7 3.7 0 0 1-.896 1.38 3.7 3.7 0 0 1-1.38.896c-.422.166-1.057.36-2.227.415-1.266.058-1.646.07-4.85.07s-3.584-.012-4.85-.07c-1.17-.055-1.805-.249-2.227-.415a3.7 3.7 0 0 1-1.38-.896 3.7 3.7 0 0 1-.896-1.38c-.166-.422-.36-1.057-.415-2.227-.058-1.266-.07-1.646-.07-4.85s.012-3.584.07-4.85c.055-1.17.249-1.805.415-2.227.217-.56.477-.96.896-1.38a3.7 3.7 0 0 1 1.38-.896c.422-.166 1.057-.36 2.227-.415 1.266-.058 1.646-.07 4.85-.07M12 0C8.741 0 8.332.014 7.052.072 5.775.13 4.905.333 4.14.63a5.9 5.9 0 0 0-2.134 1.388A5.9 5.9 0 0 0 .62 4.14C.333 4.905.13 5.775.072 7.052.014 8.332 0 8.741 0 12s.014 3.668.072 4.948c.058 1.277.261 2.147.558 2.913a5.9 5.9 0 0 0 1.388 2.134 5.9 5.9 0 0 0 2.134 1.388c.766.297 1.636.5 2.913.558C8.332 23.986 8.741 24 12 24s3.668-.014 4.948-.072c1.277-.058 2.147-.261 2.913-.558a5.9 5.9 0 0 0 2.134-1.388 5.9 5.9 0 0 0 1.388-2.134c.297-.766.5-1.636.558-2.913.058-1.28.072-1.689.072-4.948s-.014-3.668-.072-4.948c-.058-1.277-.261-2.147-.558-2.913a5.9 5.9 0 0 0-1.388-2.134A5.9 5.9 0 0 0 19.86.63c-.766-.297-1.636-.5-2.913-.558C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z" /></svg>
);

const LinkedinSVG = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" {...props}><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.124 2.062 2.062 0 0 1 0 4.124zM7.114 20.452H3.558V9h3.556v11.452z" /></svg>
);

const TelegramSVG = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" {...props}><path d="M23.91 3.79 20.3 20.84c-.36 1.64-1.31 2.05-2.65 1.28l-7.32-5.4-3.53 3.4c-.39.39-.72.72-1.47.72l.53-7.49L20.16 5.24c.6-.53-.13-.82-.93-.29L6.4 13.13l-3.51-1.1c-.76-.24-.78-.76.16-1.12l14.16-5.46c.63-.24 1.18.14.98 1.34Z" /></svg>
);

const HelpSVG = (props) => (
    <CircleHelp size={24} {...props} />
);


export {
    AboutSVG,
    AdminGearSVG,
    ApiKeySVG,
    CoinsSVG,
    CreateSVG,
    HomeSVG,
    LockPasswordSVG,
    LoginSVG,
    LogoutSVG,
    MarketsSVG,
    MenuGrowSVG,
    MenuShrinkSVG,
    NotificationsSVG,
    PollsSVG,
    ProfileSVG,
    StatsSVG,
    XSVG,
    YoutubeSVG,
    TiktokSVG,
    InstagramSVG,
    LinkedinSVG,
    TelegramSVG,
    HelpSVG
};
