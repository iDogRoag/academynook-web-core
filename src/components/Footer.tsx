import { BookOpen } from "lucide-react";
import Link from "next/link";

const Footer = () => (
  <footer className="bg-foreground text-background py-16">
    <div className="container">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-6 w-6 text-primary" />
            <span className="text-lg font-serif font-bold">AcademyNook</span>
          </div>
          <p className="text-sm opacity-70 leading-relaxed">
            Connecting parents with trusted tutors for in-person group sessions. Better learning, together.
          </p>
        </div>
        <div>
          <h4 className="font-semibold mb-4 text-sm uppercase tracking-wider opacity-60">For Parents</h4>
          <ul className="space-y-2 text-sm opacity-80">
            <li><Link href="/find-tutors" className="hover:opacity-100 transition-opacity">Find Tutors</Link></li>
            <li><Link href="/groups/new" className="hover:opacity-100 transition-opacity">Create a Group</Link></li>
            <li><Link href="/#how-it-works" className="hover:opacity-100 transition-opacity">How It Works</Link></li>
            <li><Link href="/signup" className="hover:opacity-100 transition-opacity">Pricing</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="font-semibold mb-4 text-sm uppercase tracking-wider opacity-60">For Tutors</h4>
          <ul className="space-y-2 text-sm opacity-80">
            <li><Link href="/signup?type=tutor" className="hover:opacity-100 transition-opacity">Become a Tutor</Link></li>
            <li><Link href="/jobs" className="hover:opacity-100 transition-opacity">Tutoring Jobs</Link></li>
            <li><Link href="/find-tutors" className="hover:opacity-100 transition-opacity">Browse Tutors</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="font-semibold mb-4 text-sm uppercase tracking-wider opacity-60">Company</h4>
          <ul className="space-y-2 text-sm opacity-80">
            <li><Link href="/" className="hover:opacity-100 transition-opacity">About Us</Link></li>
            <li><Link href="/" className="hover:opacity-100 transition-opacity">Privacy Policy</Link></li>
            <li><Link href="/" className="hover:opacity-100 transition-opacity">Terms of Service</Link></li>
            <li><Link href="/" className="hover:opacity-100 transition-opacity">Contact</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-background/10 mt-12 pt-8 text-center text-sm opacity-50">
        © {new Date().getFullYear()} AcademyNook. All rights reserved.
      </div>
    </div>
  </footer>
);

export default Footer;
