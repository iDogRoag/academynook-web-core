import Header from "@/components/Header";
import Footer from "@/components/Footer";
import TutorCard from "@/components/TutorCard";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search } from "lucide-react";

const mockTutors = [
  { name: "Emily Johnson", subject: "Mathematics", location: "Brooklyn, NY", rate: 45, rating: 4.9, reviews: 127, image: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=400&h=300&fit=crop", verified: true },
  { name: "Michael Chen", subject: "Physics & Chemistry", location: "Manhattan, NY", rate: 55, rating: 4.8, reviews: 89, image: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&h=300&fit=crop", verified: true },
  { name: "Sarah Williams", subject: "English Literature", location: "Queens, NY", rate: 40, rating: 4.9, reviews: 156, image: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=400&h=300&fit=crop", verified: true },
  { name: "James Okafor", subject: "Computer Science", location: "Bronx, NY", rate: 60, rating: 4.7, reviews: 64, image: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&h=300&fit=crop", verified: true },
  { name: "Maria Garcia", subject: "Spanish & French", location: "Brooklyn, NY", rate: 38, rating: 4.8, reviews: 93, image: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&h=300&fit=crop", verified: false },
  { name: "Dr. Robert Kim", subject: "Biology & AP Sciences", location: "Manhattan, NY", rate: 70, rating: 5.0, reviews: 201, image: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=400&h=300&fit=crop", verified: true },
];

const FindTutors = () => (
  <div className="min-h-screen">
    <Header />
    <main>
      <section className="py-12 bg-secondary/50">
        <div className="container space-y-6">
          <div>
            <h1 className="text-3xl md:text-4xl font-serif text-foreground">Find Tutors</h1>
            <p className="text-muted-foreground mt-2">Browse verified tutors in your area</p>
          </div>
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search by subject or name..." className="pl-10" />
            </div>
            <Select>
              <SelectTrigger className="w-full md:w-48">
                <SelectValue placeholder="Location" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Locations</SelectItem>
                <SelectItem value="brooklyn">Brooklyn</SelectItem>
                <SelectItem value="manhattan">Manhattan</SelectItem>
                <SelectItem value="queens">Queens</SelectItem>
                <SelectItem value="bronx">Bronx</SelectItem>
              </SelectContent>
            </Select>
            <Select>
              <SelectTrigger className="w-full md:w-48">
                <SelectValue placeholder="Price Range" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any Price</SelectItem>
                <SelectItem value="low">Under $40/hr</SelectItem>
                <SelectItem value="mid">$40 - $60/hr</SelectItem>
                <SelectItem value="high">$60+/hr</SelectItem>
              </SelectContent>
            </Select>
            <Button className="gap-2">
              <Search className="h-4 w-4" /> Search
            </Button>
          </div>
        </div>
      </section>

      <section className="py-12">
        <div className="container">
          <p className="text-sm text-muted-foreground mb-6">{mockTutors.length} tutors found</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {mockTutors.map((tutor, i) => (
              <TutorCard key={i} {...tutor} />
            ))}
          </div>
        </div>
      </section>
    </main>
    <Footer />
  </div>
);

export default FindTutors;
