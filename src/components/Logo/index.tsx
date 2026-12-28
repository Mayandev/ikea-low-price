export default function Logo() {
  return (
    <div className="py-6 hidden sm:flex items-center gap-2">
      <div>
        <span className="bg-ikea-yellow dark:bg-dark-black dark:border-8 dark:border-ikea-yellow w-10 h-10 rounded-full inline-block" />
        <span className="bg-ikea-blue dark:bg-dark-black dark:border-8 dark:border-ikea-blue w-10 h-10 ml-2 inline-block" />
      </div>
      <span className="font-logo dark:text-white font-bold text-4xl inline-block tracking-wide px-2">
        IKEA
      </span>
    </div>
  );
}
