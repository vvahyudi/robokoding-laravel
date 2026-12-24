<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title inertia>RoboKoding: Petualangan Robot Belajar Koding SD Kelas 1-6</title>
    <meta name="description" content="Aplikasi web belajar koding dan berpikir komputasional yang interaktif dan ramah anak untuk siswa SD Kelas 1-6 di Indonesia.">
    <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%230284c7'/%3E%3Crect x='7' y='9' width='18' height='14' rx='4' fill='%23f8fafc'/%3E%3Ccircle cx='12.5' cy='15.5' r='2' fill='%230f172a'/%3E%3Ccircle cx='19.5' cy='15.5' r='2' fill='%230f172a'/%3E%3Crect x='12' y='19.5' width='8' height='1.6' rx='0.8' fill='%230284c7'/%3E%3C/svg%3E">
    <script>
        (function(){try{var t=localStorage.getItem("robokoding_theme");if(t!=="ocean-breeze"&&t!=="cosmic-night"){t="ocean-breeze";}var r=document.documentElement;r.setAttribute("data-theme",t);if(t==="cosmic-night"){r.classList.add("dark");}else{r.classList.remove("dark");}}catch(e){}})();
    </script>
    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/app.tsx'])
    @inertiaHead
</head>
<body class="flex min-h-dvh flex-col antialiased">
    @inertia
</body>
</html>
