import React from "react";

export function GorodIdeyLogo({
  className = "w-[45px] h-[57px]",
  color = "#0052CC",
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 44.916 57.003"
      aria-label="Город идей"
      className={className}
    >
      <path
        fill={color}
        fillRule="evenodd"
        d="M30.517 0H0v48.366h3.743V57l9.5-8.637h17.274v-2.012H12.379l-6.621 6.333v-6.333H2.015V2.015h28.5Zm1.133 19.071a1.4 1.4 0 0 1-.268-.963v-6.744a1.32 1.32 0 0 1 .268-.946 1.01 1.01 0 0 1 .749-.285.95.95 0 0 1 .731.285 1.26 1.26 0 0 1 .286.946v6.744a1.33 1.33 0 0 1-.286.963.99.99 0 0 1-.731.268 1.05 1.05 0 0 1-.749-.268m-1.463-9.9a3.23 3.23 0 0 0-.767 2.319v6.494a3.3 3.3 0 0 0 .767 2.337 2.92 2.92 0 0 0 2.212.8 2.92 2.92 0 0 0 2.212-.8 3.3 3.3 0 0 0 .767-2.337v-6.495a3.23 3.23 0 0 0-.767-2.319 2.88 2.88 0 0 0-2.211-.821 2.88 2.88 0 0 0-2.213.821ZM35.906 19.2a3 3 0 0 0 .339.018h.339a1.3 1.3 0 0 0 .785-.232 1.1 1.1 0 0 0 .339-.963V8.492h6.208V19.2h1v3.211h-2V20.98H37.9v1.427h-2Zm3.764-1.32a4.7 4.7 0 0 1-.16 1.32h2.444v-8.92H39.67Zm-6.622 20.941h2.016l2.444-9.045v9.045h1.766V26.333h-2.462L34.8 33.808v-7.475h-1.752Zm5.3-13.184v-1.463h-4.319v1.463Zm-7.16 5.963h-2.694v-3.483h3.39v-1.784h-5.352v12.488h5.352v-1.784h-3.39V33.38h2.694Zm-14.465 5.437a3 3 0 0 0 .339.018h.338a1.3 1.3 0 0 0 .785-.232 1.1 1.1 0 0 0 .339-.963v-9.527h6.209v10.7h1v3.211h-2v-1.423h-5.011v1.427h-2Zm3.764-1.32a4.7 4.7 0 0 1-.161 1.32h2.444v-8.92h-2.282Zm-10.7 3.1H11.8l2.444-9.045v9.045h1.766V26.333h-2.457l-2.016 7.475v-7.475H9.788ZM25.78 8.492a2.82 2.82 0 0 1 2.194.785 3.26 3.26 0 0 1 .731 2.3V13.2a3.26 3.26 0 0 1-.731 2.3 2.82 2.82 0 0 1-2.194.785h-.928v4.695H22.89V8.492Zm-.928 1.784V14.5h.928a.97.97 0 0 0 .714-.25 1.3 1.3 0 0 0 .25-.928v-1.869a1.3 1.3 0 0 0-.25-.928.97.97 0 0 0-.714-.25Zm-6.932 8.8a1.4 1.4 0 0 1-.268-.963v-6.749a1.32 1.32 0 0 1 .268-.946 1.01 1.01 0 0 1 .749-.285.95.95 0 0 1 .731.285 1.26 1.26 0 0 1 .285.946v6.744a1.33 1.33 0 0 1-.285.963.99.99 0 0 1-.731.268 1.05 1.05 0 0 1-.748-.268Zm-1.463-9.9a3.23 3.23 0 0 0-.767 2.319v6.494a3.3 3.3 0 0 0 .767 2.337 2.92 2.92 0 0 0 2.212.8 2.92 2.92 0 0 0 2.212-.8 3.3 3.3 0 0 0 .767-2.337v-6.5a3.23 3.23 0 0 0-.767-2.319 2.88 2.88 0 0 0-2.212-.821 2.88 2.88 0 0 0-2.211.821ZM11.751 20.98H9.788V8.492h5.192v1.784h-3.229Z"
      />
    </svg>
  );
}

export function DropdownChevronIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="currentColor" className={className} aria-hidden="true">
      <path d="M512 683q-18 0-30-13L269 457q-12-12-12-30c0-23 19-42 42-42q18 0 30 12l183 183 183-183q12-12 30-12c23 0 42 19 42 42q0 18-12 30L542 670q-12 12-30 13" />
    </svg>
  );
}

export function CrossProjectsShieldIcon({ className = "w-8 h-8" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" fill="none" />
      <g transform="translate(4 2)">
        <path
          d="M24.394,2H5.58A2.822,2.822,0,0,0,3,4.576V23.031c0,.641.452,1.576,1.994,2.307,1.011.474,8.483,4.409,8.975,4.55a2.175,2.175,0,0,0,1.343.013c.984-.436,9.547-4.486,10.172-4.9A2.968,2.968,0,0,0,27,22.506V4.589A2.64,2.64,0,0,0,24.394,2Zm-1.05,21.172c-.505.333-7.326,3.55-8.111,3.9a1.715,1.715,0,0,1-1.077-.013C13.77,26.94,7.813,23.8,7,23.428a1.858,1.858,0,0,1-1.316-1.82L5.7,6.063C5.7,5,6.178,4.576,6.856,4.576H23.011c.931,0,1.237.538,1.237,1.32,0,.487.013,14.931.013,15.341A1.9,1.9,0,0,1,23.343,23.172Z"
          transform="translate(-3 -2)"
          fill="#0052CC"
        />
      </g>
    </svg>
  );
}

export function LoginIcon({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="currentColor" className={className} aria-hidden="true">
      <path d="M439.5 328.5c-7.7 7.6-12.5 18.2-12.5 29.9s4.8 22.3 12.5 29.9l81 81H128c-23.6 0-42.7 19.1-42.7 42.7s19.1 42.7 42.7 42.7h392.5l-81 81c-7.7 7.7-12.5 18.2-12.5 29.9s4.8 22.3 12.5 29.9c7.6 7.7 18.2 12.4 29.8 12.4s22.3-4.7 29.9-12.4l153.2-153.2c7.6-7.7 12.4-18.3 12.4-30s-4.8-22.5-12.4-30.2L499.2 328.5c-7.6-7.7-18.2-12.4-29.9-12.4s-22.2 4.7-29.8 12.4m413.8 482.2H554.7c-23.6 0-42.7 19-42.7 42.6s19.1 42.7 42.7 42.7h298.6c47.1-.1 85.2-38.3 85.4-85.3V213.3c-.2-47-38.3-85.2-85.4-85.3H554.7c-23.6 0-42.7 19.1-42.7 42.7s19.1 42.6 42.7 42.6h298.6z" />
    </svg>
  );
}

export function BurgerIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="currentColor" className={className} aria-hidden="true">
      <path d="M0 102h1024v123H0zm0 308h1024v122H0zm0 307h1024v123H0z" />
    </svg>
  );
}

export function SliderArrowLeftIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="currentColor" className={className} aria-hidden="true">
      <path d="M640 896c-11.8 0-22.4-4.8-30.2-12.5L268.5 542.2c-7.7-7.8-12.5-18.4-12.5-30.2s4.8-22.4 12.5-30.2l341.3-341.3c7.8-8 18.7-13 30.7-13 23.6 0 42.7 19 42.7 42.6 0 12-5 23-13 30.7L359 512l311.2 311.2c7.7 7.7 12.5 18.4 12.5 30.1 0 23.6-19.1 42.7-42.7 42.7" />
    </svg>
  );
}

export function SliderArrowRightIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="currentColor" className={className} aria-hidden="true">
      <path d="M384 896c11.8 0 22.4-4.8 30.2-12.5l341.3-341.3c7.7-7.8 12.5-18.4 12.5-30.2s-4.8-22.4-12.5-30.2L414.2 140.5c-7.8-8-18.7-13-30.7-13-23.6 0-42.7 19-42.7 42.6 0 12 5 23 13 30.7L665 512 353.8 823.2c-7.7 7.7-12.5 18.4-12.5 30.1 0 23.6 19.1 42.7 42.7 42.7" />
    </svg>
  );
}

export function StatParticipantsIcon({ className = "w-8 h-8" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="currentColor" className={className} aria-hidden="true">
      <path d="M266 99c-35 4-68 22-90 47q-36 40-37 97l1 15v-1c2 20 5 31 14 49q22 45 66 66c19 10 30 13 50 15q46 3 85-18c19-11 20-7-10-46l-27-35q-1-1-9 4c-22 11-48 7-65-11q-16-15-16-38 1-18 10-32 11-16 30-21 29-9 53 11 7 6 9 6l35-27 34-26-3-4c-5-6-21-21-30-27-11-8-32-17-47-21q-17-4-37-4zm453 0c-21 3-48 14-65 27l-19 17v1l-11 11 72 54 6-6c3-4 11-8 16-11 8-4 12-4 23-4s15 0 23 4q30 15 32 50c0 28-20 51-47 55q-17 3-34-5-8-5-9-3l-51 68c-1 3 16 14 32 20q25 10 54 10 59 1 101-42 33-31 41-75c3-17 2-50-3-67-14-50-55-89-104-101-15-4-44-5-57-3M288 431q-86 10-144 66c-32 30-66 89-88 152-10 29-20 74-20 86 0 29 16 54 42 67l13 6 153 1 4-14c11-38 27-78 42-102 21-34 52-65 84-83 27-15 52-23 102-31l36-6 33 5 46 9q91 23 144 107 23 38 40 96l5 19 154-1 12-6q38-18 42-60c2-18-11-71-28-114-10-26-30-66-43-86q-56-86-157-107c-24-5-67-5-90 0q-76 15-129 74l-20 22-9 10-12-14c-23-25-46-47-61-57q-38-26-86-36h-2c-14-2-52-4-63-3m50 91 5 2-18 11q-94 57-142 171l-6 15h-23l-25-1c-1-2 9-35 16-54 7-20 22-50 33-68q38-63 105-76c12-2 45-2 55 0m402 0c41 7 77 31 99 64v1c19 28 40 75 51 112 7 25 9 22-19 22l-25-1-5-13c-29-74-80-135-140-171l-17-9h-1q-8-3 7-5l23-2z" opacity="0.4" />
      <path d="M496 99c-97 8-169 97-157 194q6 45 30 79l-1-1c17 24 46 48 73 60 38 17 87 20 127 6 69-24 118-88 118-164l-1-17v1q-8-78-69-125c-24-18-58-31-84-32l-20-2h4zm38 90c28 8 52 31 61 60l2 23c0 37-23 69-59 82-13 4-35 5-47 1-43-12-71-56-63-98 7-33 31-59 63-68 11-3 31-3 43 0m-60 301c-37 4-60 9-86 18q-156 52-215 230-16 44-22 98v2c-3 20-1 32 6 46 9 20 31 36 52 40 13 3 593 3 606 0 30-5 55-31 59-61q1-21-8-71c-28-134-102-234-207-276-27-11-50-17-84-23-15-2-88-4-101-3m72 89q191 20 235 240 3 15 2 18l-272 1-270-1 1-7c1-24 18-77 33-109q55-114 172-137c30-6 67-8 99-5" />
    </svg>
  );
}

export function StatThemesIcon({ className = "w-8 h-8" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="currentColor" className={className} aria-hidden="true">
      <path d="M103 105c-25 3-48 18-58 38-10 21-9 4-9 316 0 313-1 297 10 318 5 12 19 25 32 31 19 9 25 9 187 9 129 0 152 0 163 2 29 7 39 26 40 76 0 19 0 21 3 21l85 4 1-5-1-341c-1-306-1-338-4-351q-15-82-79-105c-20-8-37-11-67-13-23-1-292-2-303 0m313 91c31 4 40 11 46 34 4 17 6 87 6 298 0 198 0 209-3 208l-17-4-4-1c-18-3-19-3-150-3l-150-1-19-1V192l139 1c83 0 145 1 152 3" opacity="0.4" />
      <path d="M623 105c-39 2-59 7-84 18-13 7-18 11-30 22s-15 17-21 30q-13 25-17 58c-2 11-2 104-3 351l-1 336 18-1 44-2 27-2 1-28q1-28 3-37c4-10 13-22 22-26 14-7 20-7 182-8 139 0 156-1 166-3q35-9 49-38c9-19 9-13 9-313 0-191 0-282-2-291q-6-49-54-64c-9-2-23-3-147-3zm276 355v267H752c-150 1-154 1-183 7l-11 3-1-246c0-227 1-246 4-258 5-23 11-29 30-35 16-4 40-5 177-5l131-1z" />
    </svg>
  );
}

export function StatProjectsIcon({ className = "w-8 h-8" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="currentColor" className={className} aria-hidden="true">
      <path d="M879 121q-9 5-15 11L703 320c-84 100-154 181-155 181l-86-65c-90-69-94-71-112-67-22 5-36 29-30 49q2 9 7 14c7 10 179 141 193 148 11 6 16 7 29 7 22 0 35-6 51-23 18-18 324-377 329-386 6-9 6-28 2-37-11-19-33-28-52-20" />
      <path d="M467 24C260 47 97 191 47 395c-10 40-13 63-13 115 0 54 2 73 13 118 61 263 323 425 580 359 177-45 314-189 353-373 9-44 13-107 6-120-11-22-41-29-60-14q-18 12-17 42c0 23-5 62-12 90-23 95-83 182-162 238-38 27-96 52-147 63-109 23-232-7-322-79-16-14-48-46-62-63-99-124-118-298-48-441 49-100 133-174 236-207q99-33 197-12c34 8 43 8 55 3q20-11 21-36 1-33-42-43c-47-11-115-16-156-11" opacity="0.4" />
    </svg>
  );
}

export function StatIdeasIcon({ className = "w-8 h-8" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="currentColor" className={className} aria-hidden="true">
      <path d="M486 43c-73 5-140 33-193 76l1-1c-18 14-49 46-62 63q-54 72-67 164v2c-3 22-4 64-1 85q15 107 80 185c55 66 132 109 219 122 25 3 73 3 98 0 115-17 215-90 265-193q35-69 36-154 0-85-37-156l1 2q-28-58-73-100C681 70 583 35 486 43m80 87c108 24 190 108 209 217 4 23 4 64 1 85q-14 84-73 146c-73 77-187 102-288 63-53-21-102-62-131-109q-34-58-38-121-6-92 44-167 39-59 101-90l2-1c27-13 44-19 76-25 23-4 72-3 97 2M374 329c-30 8-58 34-69 63-15 39-6 80 23 110 21 21 40 29 74 30l21 1v34c0 38 1 42 11 53q13 13 30 13 11 0 18-4c9-5 19-16 21-24l2-39v-33h17v30l2 38q7 25 33 31 20 4 36-11c11-11 13-18 13-56v-32h17c22 0 32-2 49-11 16-7 36-25 44-39 19-33 19-75 1-105-12-21-37-41-57-48-13-4-46-5-59-1-19 5-32 12-47 27q-32 32-32 80v15h-17v-19c0-32-9-54-30-75q-16-17-39-26h-1c-12-5-48-6-61-2m39 83q10 6 10 27v12h-12l-18-2q-11-6-12-19v-3c1-10 10-19 20-19q8 1 12 4m224-1q10 5 10 18c0 7-1 9-6 15s-6 6-20 7h-15v-14c0-14 0-15 4-20q12-13 27-6" opacity="0.4" />
      <path d="M473 40c-76 8-153 45-208 100-64 64-103 151-103 248q1 59 19 113l-1-2c26 78 81 147 151 188q25 14 28 25c2 4 3 24 3 107q-1 101 2 110 9 35 40 51l12 6h192l12-6c13-6 26-19 33-31 9-16 9-22 9-133V715l4-7q3-6 22-18c27-16 44-29 66-50 31-30 51-57 69-93q38-71 39-159-1-49-13-93l1 2c-24-87-78-160-157-209-63-38-143-56-220-48m85 84c33 6 75 23 101 41 81 54 127 147 119 241-3 38-10 66-26 99-26 52-57 84-116 120q-27 17-43 45l-1 1c-12 24-12 23-13 135l-1 99H444l-1-103c0-101 0-103-4-114-10-28-27-49-60-68q-100-61-127-171c-14-58-8-120 18-176 21-44 59-87 103-114q49-29 110-37c17-2 55-1 75 2" />
    </svg>
  );
}

export function ThumbUpIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="currentColor" className={className} aria-hidden="true">
      <path d="M128 875h128V405H128zm768-397c0-39-34-73-77-73H614l47-166v-13c0-13-4-30-17-38l-38-39-248 239q-19 20-21 51v363c0 39 34 73 73 73h294c30 0 55-17 68-43l111-256q5-13 4-26v-72z" />
    </svg>
  );
}

export function ThumbDownIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="currentColor" className={className} aria-hidden="true">
      <path d="M768 192h128v469H768zM128 589h9v-86q1-7 4-12l111-256q9-20 27-31 19-12 41-12h294q19 0 36 10t27 27 10 36v362q0 16-6 29-5 12-15 22L418 917l-38-38q-9-6-14-18-3-9-3-20v-13l47-167H205q-21 0-39-10-17-10-28-26-10-17-10-36" />
    </svg>
  );
}

export function VotesCountIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="currentColor" className={className} aria-hidden="true">
      <path d="M512 512c118 0 213-96 213-213S630 85 512 85s-213 96-213 214c0 117 95 213 213 213m0-341c71 0 128 57 128 128s-57 128-128 128-128-58-128-128 57-128 128-128m421 652c-58-160-227-268-421-268-192 0-366 112-422 273q-5 12-5 26 1 28 16 48c16 22 42 37 71 37h681c47 0 86-39 86-86q0-17-6-30zm-81 30H171c44-127 184-213 341-213 156 0 296 88 341 213z" />
    </svg>
  );
}

export function ClockIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="currentColor" className={className} aria-hidden="true">
      <path d="M512 149q79 0 150 30 69 29 122 82t82 122q30 72 30 150 0 79-30 150-29 69-82 122t-122 82q-71 30-150 30-69 0-133-23-61-22-111-63t-85-97l64-64q26 49 66 86 40 36 91 56t108 20q61 0 117-23 54-23 95-64t63-95q24-55 24-117 0-61-24-117-22-53-63-94-41-42-95-64-56-23-117-23-69 0-130 30-58 28-100 81l102 102H128V192l94 94q34-43 80-73 46-31 99-47 54-17 111-17m171 444-39 68-175-102 17-26h-17V320h86v201z" />
    </svg>
  );
}

export function HeartIcon({ className = "w-4 h-4", filled = false }: { className?: string; filled?: boolean }) {
  if (filled) {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
      </svg>
    );
  }
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="currentColor" className={className} aria-hidden="true">
      <path d="M448 346q-8-32-15-53-15-44-35-77-27-45-60-70-42-30-92-30-44 0-81 20-41 21-64 60-26 44-26 105 0 71 44 150 43 78 126 158 84 81 203 157 119-76 203-157 83-80 126-158 44-79 44-150 0-61-26-105-23-39-65-60-37-20-81-20-65 0-114 51-37 38-63 101-16 39-24 78M0 301q0-63 21-114 20-47 57-81 34-31 79-47 43-16 89-16 43 0 82 13 40 14 70 40 33 28 50 67 17-39 50-67 30-26 70-40 39-13 81-13 47 0 90 16 45 16 79 48 37 33 56 80 22 51 22 114 0 79-42 164-47 95-142 188-105 103-264 200-159-97-264-200-95-93-142-188Q0 380 0 301" />
    </svg>
  );
}

export function ForwardShareIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="currentColor" className={className} aria-hidden="true">
      <path d="M593 313v-66q0-11 6-21 5-9 14-15 10-5 21-5 9 0 16 3 8 3 13 9l189 189q6 6 9 13 3 8 3 16t-3 16q-3 7-9 13L663 654q-5 6-13 9t-16 3q-11 0-21-5-9-6-14-15-6-10-6-21v-70q-103 0-186 23-83 22-149 69-66 46-118 118 23-112 72-199 56-101 145-164 99-70 236-89" />
    </svg>
  );
}

export function MapLocationIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="currentColor" className={className} aria-hidden="true">
      <path d="M737 287 305 468l146 56 35 14 70 181Zm159-159L574 896h-42L420 604 128 491v-42Z" />
    </svg>
  );
}

export function ExternalPlatformIcon({ id }: { id: string }) {
  switch (id) {
    case "ed":
      return (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44" className="w-20 h-20 rounded-[19px]" aria-hidden="true">
          <defs>
            <linearGradient id="edGrad" x1="0.2" x2="1.1" y1="0.2" y2="1">
              <stop offset="0" stopColor="#ffb21d" />
              <stop offset="1" stopColor="#ff531d" />
            </linearGradient>
          </defs>
          <rect width="44" height="44" fill="url(#edGrad)" rx="10" />
          <path fill="#fff" d="m22.5 10.2-2.1 5.1h2.6l2.1-5.1Zm2.8 2.6-1.1 2.5h4.4v13.2H15.2V15.3h3.7l1.1-2.5h-7.4v18.3h18.7V12.8Z" />
        </svg>
      );
    case "ag":
      return (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44" className="w-20 h-20 rounded-[19px]" aria-hidden="true">
          <rect width="44" height="44" fill="#01716d" rx="10" />
          <path fill="#ffba34" d="m19.6 18.2-.4 1.5a.7.7 0 0 1-.5.5l-6.6 1.8 6.6 1.8a.7.7 0 0 1 .5.5l.4 1.5-8.8-2.3a.7.7 0 0 1-.5-.7v-1.6a.7.7 0 0 1 .5-.7Z" />
          <path fill="#fff" d="m24.4 18.2.4 1.5a.7.7 0 0 0 .5.5l2 .6-.7 2.6-1.3.4a.7.7 0 0 0-.5.5l-.4 1.5 8.8-2.3a.7.7 0 0 0 .5-.7v-1.6a.7.7 0 0 0-.5-.7Zm4.4 4.7.4-1.6 2.8.7Z" />
          <path fill="#ef4d74" d="M23.5 10.7a.7.7 0 0 0-.7-.5h-1.6a.7.7 0 0 0-.7.5l-1.8 6.9 2-.5 1.3-5.1 1.4 5.1 2 .5Z" />
          <path fill="#00c0f3" d="m23.4 26.9-1.4 5.1-1.3-5.1-2-.5 1.8 6.9a.7.7 0 0 0 .7.5h1.6a.7.7 0 0 0 .7-.5l1.8-6.9Z" />
        </svg>
      );
    case "deti":
      return (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" className="w-20 h-20 rounded-[19px] shadow-xs" aria-hidden="true">
          <rect width="80" height="80" fill="#ffffff" rx="19" stroke="#E5E7EB" strokeWidth="1.5" />
          <rect x="8" y="16" width="64" height="48" rx="12" fill="#f7f9fc" />
          <circle cx="24" cy="34" r="10" fill="#ffb867" />
          <circle cx="42" cy="32" r="11" fill="#DC2626" />
          <circle cx="58" cy="36" r="9" fill="#00aeef" />
          <text x="40" y="57" textAnchor="middle" fill="#1473e6" fontSize="11" fontWeight="800" fontFamily="Arial, sans-serif">ДЕТЯМ</text>
        </svg>
      );
    case "ng":
      return (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" className="w-20 h-20 rounded-[19px]" aria-hidden="true">
          <rect width="80" height="80" fill="#e8f7fc" rx="19" />
          <path d="M40 16C28.95 16 20 24.95 20 36c0 14 20 30 20 30s20-16 20-30c0-11.05-8.95-20-20-20z" fill="#0095d9" />
          <path d="M40 26l-10 10h6v10h8V36h6L40 26z" fill="#ffffff" />
        </svg>
      );
    case "gz":
      return (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" className="w-20 h-20 rounded-[19px]" aria-hidden="true">
          <rect width="80" height="80" fill="#ffe135" rx="19" />
          <text x="40" y="37" textAnchor="middle" fill="#282828" fontSize="12" fontWeight="800" fontFamily="Arial, sans-serif">ГОРОД</text>
          <text x="40" y="51" textAnchor="middle" fill="#282828" fontSize="11" fontWeight="700" fontFamily="Arial, sans-serif">ЗАДАНИЙ</text>
        </svg>
      );
    case "mp":
      return (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44" className="w-20 h-20 rounded-[19px]" aria-hidden="true">
          <defs>
            <linearGradient id="mpGrad" x1="1.2" x2="0.3" y1="1.2" y2="0.3">
              <stop offset="0" stopColor="#1943b5" />
              <stop offset="1" stopColor="#0c76c2" />
            </linearGradient>
          </defs>
          <rect width="44" height="44" fill="url(#mpGrad)" rx="10" />
          <path fill="#fff" d="M14.1 29.4V21l2.1.9v5.6h14.5v1.9Z" />
          <path fill="#ff3e49" d="M30.7 22.2H28.6v-6.6l-6.2 3.8-8.3-4.7v-1.9l8.3 4.7 8.3-4.7Z" />
        </svg>
      );
    case "uslugi":
    default:
      return (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44" className="w-20 h-20 rounded-[19px] shadow-xs" aria-hidden="true">
          <rect width="44" height="44" fill="#ffffff" rx="10" stroke="#E5E7EB" strokeWidth="1" />
          <path fill="#e31e33" fillRule="evenodd" d="M26 30.8c1.5.1 2.4-.8 2.4-2.4V12.5a.6.6 0 0 0-.6-.6H12.6a.6.6 0 0 0-.6.6v16.1a1.9 1.9 0 0 0 2 1.8h4.5c.6 0 .7 0 .7.5v3l2.2-2.1a5.5 5.5 0 0 1 4.6-1ZM14.2 28.4V14.1h12v14.3h-8.5a2.5 2.5 0 0 0-3.5 0Z" />
        </svg>
      );
  }
}

export function VkIcon({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" className={className} aria-hidden="true">
      <path
        fill="#ffffff"
        d="M15.07 19.2c-5.47 0-8.59-3.75-8.72-9.99h2.74c.09 4.58 2.11 6.52 3.71 6.92V9.21h2.58v3.95c1.58-.17 3.24-1.97 3.8-3.95h2.58c-.43 2.44-2.23 4.24-3.51 4.98 1.28.6 3.33 2.17 4.11 5.01h-2.84c-.61-1.9-2.13-3.37-4.14-3.57v3.57h-.31Z"
      />
    </svg>
  );
}
