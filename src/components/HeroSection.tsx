"use client";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ArrowRight, Users, Shield, Star } from "lucide-react";
import heroImage from "@/assets/hero-illustration.jpg";
import Image from "next/image";

const HeroSection = () => {
  const router = useRouter();

  return (
    <section className="relative overflow-hidden py-20 md:py-28">
      <div className="container">
        <div className="grid md:grid-cols-2 gap-12 items-center">
          <div className="space-y-8">
            <div className="inline-flex items-center gap-2 bg-primary/10 text-primary rounded-full px-4 py-1.5 text-sm font-medium">
              <Star className="h-4 w-4 fill-accent text-accent" />
              Trusted by 2,000+ families
            </div>
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-serif leading-tight text-foreground">
              Find the Perfect Tutor for Your Child
            </h1>
            <p className="text-lg text-muted-foreground leading-relaxed max-w-lg">
              Connect with verified tutors, form study groups with other parents, and give your child the personalized attention they deserve — all in person.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <Button size="lg" className="gap-2 text-base px-8" onClick={() => router.push('/signup')}>
                Get Started <ArrowRight className="h-4 w-4" />
              </Button>
              <Button size="lg" variant="outline" className="text-base px-8" onClick={() => router.push('/find-tutors')}>
                Browse Tutors
              </Button>
            </div>
            <div className="flex items-center gap-6 pt-2">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Shield className="h-4 w-4 text-primary" />
                Background checked
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Users className="h-4 w-4 text-primary" />
                Group sessions
              </div>
            </div>
          </div>
          <div className="relative">
            <div className="rounded-2xl overflow-hidden shadow-2xl shadow-primary/10">
              <Image
                src={heroImage}
                alt="Children studying together with a tutor"
                className="w-full h-auto object-cover"
                priority
              />
            </div>
            <div className="absolute -bottom-4 -left-4 bg-card rounded-xl p-4 shadow-lg border">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-success/10 flex items-center justify-center">
                  <Star className="h-5 w-5 text-success fill-success" />
                </div>
                <div>
                  <p className="text-sm font-semibold">4.9 Average Rating</p>
                  <p className="text-xs text-muted-foreground">From 5,000+ reviews</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
