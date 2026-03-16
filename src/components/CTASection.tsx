import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";

const CTASection = () => {
  const navigate = useNavigate();

  return (
    <section className="py-20">
      <div className="container">
        <div className="bg-primary rounded-3xl p-10 md:p-16 text-center space-y-6">
          <h2 className="text-3xl md:text-4xl font-serif text-primary-foreground">
            Ready to Find the Perfect Tutor?
          </h2>
          <p className="text-primary-foreground/80 max-w-lg mx-auto">
            Join thousands of parents who trust AcademyNook for personalized, affordable, in-person tutoring.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button size="lg" variant="secondary" className="gap-2 text-base px-8" onClick={() => navigate('/signup')}>
              Get Started Free <ArrowRight className="h-4 w-4" />
            </Button>
            <Button size="lg" variant="outline" className="text-base px-8 border-primary-foreground/30 text-primary-foreground hover:bg-primary-foreground/10" onClick={() => navigate('/signup?type=tutor')}>
              I'm a Tutor
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default CTASection;
